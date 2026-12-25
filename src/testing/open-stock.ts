import { http, HttpResponse } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  Item,
  LowStockThresholdUpdate,
  Outlet,
  Session,
  StockAdjustmentCreate,
  StockCount,
  StockCountCreate,
  StockLevel,
  StockMovement,
  StockReceiptCreate,
  WasteEntryCreate,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { now } from "./now.ts";
import { openPage } from "./open-page.tsx";
import { everybody, listed, rina } from "./people.ts";
import { allPermissions } from "./permissions.ts";
import { listProducts } from "./products.ts";
import { session } from "./session.ts";
import {
  items as allItems,
  levels as allLevels,
  changeLevel,
  countLine,
  counts as allCounts,
  listAlerts,
  level,
  listCounts,
  listLevels,
  listMovements,
  movement,
  movements as allMovements,
  outlets as allOutlets,
  stockCount,
} from "./stock.ts";
import type { SuccessBody } from "./success-body.ts";

type Stock = {
  outlets?: Outlet[];
  levels?: StockLevel[];
  /** The newest first, as the counts. */
  movements?: StockMovement[];
  counts?: StockCount[];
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
    movements = allMovements,
    counts = allCounts,
    items: catalogue = allItems,
    user: { permissions = allPermissions, ...user } = {},
    isReadOnly = false,
  }: Stock = {},
) {
  const canViewCosts = permissions.includes("costs.view");
  const items = canViewCosts
    ? catalogue
    : catalogue.map((item) => ({ ...item, costAmount: null }));
  let stored = levels.map((level) =>
    canViewCosts
      ? level
      : { ...level, averageCostAmount: null, unitCostAmount: null },
  );
  const at = (outletId: unknown) =>
    stored.filter((level) => level.outletId === outletId);
  const change = (before: StockLevel, changes: Partial<StockLevel>) => {
    const after = changeLevel(before, changes);
    stored = stored.map((level) => (level === before ? after : level));
    return after;
  };
  let history = movements.map((entry) =>
    canViewCosts ? entry : { ...entry, totalCostAmount: null },
  );
  /** What is on hand. An item that never came in has none. */
  const levelOf = (outletId: unknown, itemId: string) => {
    const known = at(outletId).find((level) => level.itemId === itemId);
    if (known) return known;
    const outlet = outlets.find(({ id }) => id === outletId);
    const item = items.find(({ id }) => id === itemId);
    if (!item) throw new Error(`No item ${itemId} in the test.`);
    return level(item, "0", { outlet });
  };
  /** Stores a change. The first one of an item makes its level. */
  const add = (
    outletId: unknown,
    itemId: string,
    { quantityDelta, ...entry }: Partial<StockMovement>,
  ) => {
    const before = levelOf(outletId, itemId);
    if (!stored.includes(before)) stored = [...stored, before];
    const after = change(before, {
      onHand: String(Number(before.onHand) + Number(quantityDelta)),
    });
    const added = movement(after, {
      id: crypto.randomUUID(),
      quantityDelta,
      isNegativeAfter: after.isNegative,
      staffId: rina.id,
      ...entry,
    });
    history = [added, ...history];
    return added;
  };

  let counted = counts.map((count) =>
    canViewCosts
      ? count
      : {
          ...count,
          totalDifferenceCostAmount: null,
          lines: count.lines.map((line) => ({
            ...line,
            differenceCostAmount: null,
          })),
        },
  );

  /** The writes that were stored, oldest first. */
  const written: { path: string; body: unknown }[] = [];
  const answers = new Map<string, { sent: string; result: Result }>();
  let isAnswerLost = false;
  /** Stores a write once, by the id that the page gave it. */
  const create = async <Body extends { id: string }>(
    request: Request,
    // Only a till says when it happened.
    store: (body: Omit<Body, "occurredAt">) => Result,
  ) => {
    const { pathname: path } = new URL(request.url);
    const text = await request.text();
    const body = JSON.parse(text) as Body;
    // Another outlet makes it another write too.
    const sent = `${path} ${text}`;
    const known = answers.get(body.id);
    if (known && known.sent !== sent) return fail(409, "E-100009");
    const result = known?.result ?? store(body);
    if (!known) {
      written.push({ path, body });
      answers.set(body.id, { sent, result });
    }
    if (!isAnswerLost) return ok(result);
    isAnswerLost = false;
    return HttpResponse.error();
  };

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
    http.get(
      "/api/outlets/:outletId/stock-levels/:itemId",
      ({ params: { outletId, itemId } }) => {
        const found = at(outletId).find((level) => level.itemId === itemId);
        return found ? ok(found) : fail(404, "E-220001", { field: "itemId" });
      },
    ),
    http.get(
      "/api/outlets/:outletId/stock-movements",
      ({ request, params: { outletId } }) => {
        const { result, meta } = listMovements(
          history.filter((entry) => entry.outletId === outletId),
          new URL(request.url),
        );
        return ok(result, meta);
      },
    ),
    http.get(
      "/api/outlets/:outletId/stock-counts",
      ({ request, params: { outletId } }) => {
        const { result, meta } = listCounts(
          counted.filter((count) => count.outletId === outletId),
          new URL(request.url),
        );
        return ok(result, meta);
      },
    ),
    http.get(
      "/api/outlets/:outletId/stock-counts/:stockCountId",
      ({ params: { outletId, stockCountId } }) => {
        const found = counted.find(
          (count) => count.outletId === outletId && count.id === stockCountId,
        );
        return found
          ? ok(found)
          : fail(404, "E-220001", { field: "stockCountId" });
      },
    ),
    http.post<{ outletId: string }>(
      "/api/outlets/:outletId/stock-counts",
      ({ request, params: { outletId } }) =>
        create<StockCountCreate>(request, ({ id, name = null, lines }) => {
          const found = lines.map(({ itemId, countedQuantity }) =>
            countLine(levelOf(outletId, itemId), countedQuantity),
          );
          for (const { itemId, movementId, difference } of found) {
            if (movementId === null) continue;
            add(outletId, itemId, {
              id: movementId,
              type: "count",
              reason: null,
              quantityDelta: difference,
            });
          }
          const added = stockCount({ id, outletId, name, lines: found });
          counted = [added, ...counted];
          return added;
        }),
    ),
    http.get("/api/staff", ({ request }) => {
      const { searchParams } = new URL(request.url);
      const { rows, total } = listed(everybody, searchParams);
      return ok(rows, { total });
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
        written.push({ path: new URL(request.url).pathname, body });
        return ok(change(before, body));
      },
    ),
    http.post(
      "/api/outlets/:outletId/stock-adjustments",
      ({ request, params: { outletId } }) =>
        create<StockAdjustmentCreate>(request, ({ itemId, ...entry }) =>
          add(outletId, itemId, entry),
        ),
    ),
    http.post(
      "/api/outlets/:outletId/waste-entries",
      ({ request, params: { outletId } }) =>
        create<WasteEntryCreate>(request, ({ itemId, quantity, ...entry }) =>
          add(outletId, itemId, {
            ...entry,
            type: "waste",
            quantityDelta: `-${quantity}`,
          }),
        ),
    ),
    http.post(
      "/api/outlets/:outletId/stock-receipts",
      ({ request, params: { outletId } }) =>
        create<StockReceiptCreate>(request, ({ id, lines, ...texts }) =>
          lines.map(({ itemId, quantity, unitCostAmount }) =>
            add(outletId, itemId, {
              ...texts,
              type: "goods_in",
              reason: null,
              quantityDelta: quantity,
              unitCostAmount,
              documentId: id,
            }),
          ),
        ),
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
  return {
    ...page,
    written,
    /** The next write is stored, and the page never learns of it. */
    loseNextAnswer: () => {
      isAnswerLost = true;
    },
  };
}

/** The same on the Sunday that the design draws, in a browser in Jakarta. */
export function openStockOnSunday(url: string, stock?: Stock) {
  vi.stubEnv("TZ", "Asia/Jakarta");
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  return openStock(url, stock);
}

type Result = SuccessBody["result"];
