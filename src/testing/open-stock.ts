import { http } from "msw";
import type {
  Item,
  LowStockThresholdUpdate,
  Outlet,
  Session,
  StockLevel,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { allPermissions } from "./permissions.ts";
import { listProducts } from "./products.ts";
import { session } from "./session.ts";
import {
  items as allItems,
  levels as allLevels,
  changeLevel,
  listAlerts,
  listLevels,
  outlets as allOutlets,
} from "./stock.ts";

type Stock = {
  outlets?: Outlet[];
  levels?: StockLevel[];
  items?: Item[];
  user?: Partial<Session>;
  /** Whether the business has not paid, so that nobody can change anything. */
  isReadOnly?: boolean;
};

/**
 * Opens a page of the stock that the design draws, with the changes of the test.
 * It answers to an address and stores a write as the API does.
 */
export function openStock(
  url: string,
  {
    outlets = allOutlets,
    levels = allLevels,
    items = allItems,
    user: { permissions = allPermissions, ...user } = {},
    isReadOnly = false,
  }: Stock = {},
) {
  const canViewCosts = permissions.includes("costs.view");
  let stored = levels.map((level) =>
    canViewCosts ? level : { ...level, averageCostAmount: null },
  );
  const at = (outletId: unknown) =>
    stored.filter((level) => level.outletId === outletId);
  /** The writes that were stored, oldest first. */
  const sent: { path: string; body: unknown }[] = [];

  apiServer.use(
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/items", ({ request }) => {
      const { result, meta } = listProducts(items, new URL(request.url));
      return ok(result, meta);
    }),
    http.get("/api/outlets/:outletId/stock-levels", ({ request, params }) => {
      const { result, meta } = listLevels(
        at(params.outletId),
        new URL(request.url),
      );
      return ok(result, meta);
    }),
    http.get("/api/stock-alerts", ({ request }) => {
      const url = new URL(request.url);
      const { result, meta } = listAlerts(
        at(url.searchParams.get("outletId")),
        url,
      );
      return ok(result, meta);
    }),
    http.put<{ outletId: string; itemId: string }, LowStockThresholdUpdate>(
      "/api/outlets/:outletId/stock-levels/:itemId/low-stock-threshold",
      async ({ request, params: { outletId, itemId } }) => {
        const body = await request.json();
        const before = at(outletId).find((level) => level.itemId === itemId);
        if (!before) return fail(404, "E-220001", { field: "itemId" });
        const after = changeLevel(before, body);
        stored = stored.map((level) => (level === before ? after : level));
        sent.push({ path: new URL(request.url).pathname, body });
        return ok(after);
      },
    ),
  );
  const page = openPage(url, {
    outletIds: outlets.map(({ id }) => id),
    subscriptionStatus: {
      ...session().subscriptionStatus,
      sellingAllowed: !isReadOnly,
    },
    permissions,
    ...user,
  });
  return { ...page, sent };
}
