import { http } from "msw";
import type {
  Item,
  Outlet,
  Session,
  StockLevel,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { allPermissions } from "./permissions.ts";
import { listProducts } from "./products.ts";
import { session } from "./session.ts";
import {
  items as allItems,
  levels as allLevels,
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

/** Opens a page of the stock that the design draws, with the changes of the test. */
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
  const stored = levels.map((level) =>
    canViewCosts ? level : { ...level, averageCostAmount: null },
  );
  const at = (outletId: unknown) =>
    stored.filter((level) => level.outletId === outletId);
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
  );
  return openPage(url, {
    outletIds: outlets.map(({ id }) => id),
    subscriptionStatus: {
      ...session().subscriptionStatus,
      sellingAllowed: !isReadOnly,
    },
    permissions,
    ...user,
  });
}
