import type {
  Item,
  Outlet,
  StockAlert,
  StockCount,
  StockCountLine,
  StockLevel,
  StockMovement,
} from "../lib/api/generated/model/index.valibot.ts";
import { minutesAgo, now, sunday } from "./now.ts";
import { bintaro, kemang, sudirman } from "./outlets.ts";
import { budi, rina, sari } from "./people.ts";
import { bottledTea, croissant, product, water } from "./products.ts";

// The stock of Kemang as the design draws it, for a business with three outlets.
export const outlets = [bintaro, kemang, sudirman];

const ingredient = (end: string, name: string, unit: string) =>
  product(end, name, {
    unit,
    price: null,
    isIngredient: true,
    isStocked: true,
  });
export const beans = ingredient("30", "Biji kopi house blend", "g");
export const cup = ingredient("31", "Cup plastik 16 oz", "pcs");
export const palmSugar = ingredient("32", "Gula aren cair", "ml");
export const milk = ingredient("33", "Susu UHT full cream", "ml");
export const pastry: Item = { ...croissant, isStocked: true };
export { bottledTea, water };
export const items = [water, beans, pastry, cup, palmSugar, milk, bottledTea];

/** Not among the items: it never came in. */
export const caramel = ingredient("35", "Sirup karamel", "ml");
/** Not among the items: nobody tracks its stock. */
export const ice: Item = {
  ...ingredient("34", "Es batu", "g"),
  isStocked: false,
};

type Quantities = Pick<
  StockLevel,
  "onHand" | "lowStockThreshold" | "averageCostAmount"
>;

/** With what the API works out: the cost that counts and the two marks. */
export function changeLevel(
  before: Omit<StockLevel, "isLow" | "isNegative">,
  changes: Partial<Quantities>,
): StockLevel {
  const after = { ...before, ...changes };
  const { lowStockThreshold: limit } = after;
  const onHand = Number(after.onHand);
  return {
    ...after,
    // The typed cost of the item counts until goods come in with a price.
    unitCostAmount:
      after.averageCostAmount !== null && Number(after.averageCostAmount) === 0
        ? after.unitCostAmount
        : after.averageCostAmount,
    isLow: limit !== null && onHand <= Number(limit),
    isNegative: onHand < 0,
  };
}

export function level(
  { id: itemId, name: itemName, unit, isStocked, costAmount }: Item,
  onHand: string,
  {
    outlet = kemang,
    ...changes
  }: Partial<Quantities> & { outlet?: Outlet } = {},
): StockLevel {
  return changeLevel(
    {
      outletId: outlet.id,
      itemId,
      itemName,
      unit,
      isStocked,
      onHand,
      lowStockThreshold: null,
      averageCostAmount: "0",
      unitCostAmount: costAmount,
      updatedAt: minutesAgo(30),
    },
    changes,
  );
}

export const levels = [
  level(water, "48", { lowStockThreshold: "12", averageCostAmount: "3500" }),
  level(beans, "4250", { lowStockThreshold: "2000", averageCostAmount: "260" }),
  level(pastry, "6", { averageCostAmount: "14000" }),
  level(cup, "-24", { lowStockThreshold: "100", averageCostAmount: "850" }),
  level(palmSugar, "650", {
    lowStockThreshold: "1000",
    averageCostAmount: "45",
  }),
  level(milk, "1800", { lowStockThreshold: "5000", averageCostAmount: "18" }),
  level(bottledTea, "30", {
    lowStockThreshold: "12",
    averageCostAmount: "5200",
  }),
];

/** One line of the history: by default a correction that adds one. */
export function movement(
  { itemId, itemName, outletId, unit }: StockLevel,
  changes: Partial<StockMovement> = {},
): StockMovement {
  return {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8a01",
    outletId,
    itemId,
    itemName,
    unit,
    soldItemName: null,
    type: "adjustment",
    quantityDelta: "1",
    wastedQuantity: null,
    unitCostAmount: null,
    totalCostAmount: null,
    averageCostAfterAmount: null,
    isNegativeAfter: false,
    reason: "correction",
    note: null,
    reference: null,
    documentId: null,
    saleId: null,
    saleLineId: null,
    recipeVersionId: null,
    staffId: null,
    refundId: null,
    occurredAt: now.toISOString(),
    businessDate: sunday,
    createdAt: now.toISOString(),
    ...changes,
  };
}

const change = (
  end: string,
  item: Item,
  minutes: number,
  changes: Partial<StockMovement>,
) =>
  movement(level(item, "0"), {
    id: `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8b${end}`,
    reason: null,
    staffId: rina.id,
    occurredAt: minutesAgo(minutes),
    ...changes,
  });

/** What changed the stock of Kemang, the newest first. */
export const movements = [
  change("01", milk, 0, {
    type: "waste",
    reason: "expired",
    quantityDelta: "-500",
    totalCostAmount: "-9000",
  }),
  change("02", beans, 27, {
    type: "sale",
    soldItemName: "Es Kopi Susu Gula Aren",
    quantityDelta: "-36",
    totalCostAmount: "-9360",
    staffId: budi.id,
  }),
  change("03", cup, 82, {
    type: "sale",
    soldItemName: "Es Kopi Susu Gula Aren",
    isNegativeAfter: true,
    quantityDelta: "-2",
    totalCostAmount: "-1700",
    staffId: sari.id,
  }),
  change("04", milk, 320, {
    type: "goods_in",
    reference: "INV/2026/12/0412",
    quantityDelta: "12000",
    totalCostAmount: "216000",
  }),
  change("05", beans, 1012, {
    reason: "correction",
    quantityDelta: "-250",
    totalCostAmount: "-65000",
    businessDate: "2026-12-19",
  }),
  change("06", pastry, 1350, {
    type: "refund_return",
    quantityDelta: "1",
    totalCostAmount: "14000",
    staffId: budi.id,
    businessDate: "2026-12-19",
  }),
  change("07", water, 3272, {
    reason: "opening_balance",
    quantityDelta: "48",
    totalCostAmount: "0",
    businessDate: "2026-12-18",
  }),
];

/** What a count finds for one item, as the API works it out. */
export function countLine(
  { itemId, itemName, onHand, averageCostAmount, unitCostAmount }: StockLevel,
  countedQuantity: string,
): StockCountLine {
  const difference = Number(countedQuantity) - Number(onHand);
  return {
    itemId,
    itemName,
    expectedQuantity: onHand,
    countedQuantity,
    difference: String(difference),
    // An unknown cost counts as 0. Without the right to costs there is none.
    differenceCostAmount:
      averageCostAmount && String(difference * Number(unitCostAmount)),
    movementId: difference === 0 ? null : crypto.randomUUID(),
  };
}

/** A stock count of Kemang, by default that of the Sunday. */
export function stockCount(changes: Partial<StockCount> = {}): StockCount {
  const costs = (changes.lines ?? []).map((line) => line.differenceCostAmount);
  return {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d01",
    outletId: kemang.id,
    name: "Opname mingguan",
    countedBy: rina.id,
    countedAt: "2026-12-20T14:15:00.000Z",
    businessDate: sunday,
    totalDifferenceCostAmount: costs.includes(null)
      ? null
      : String(costs.reduce((sum, cost) => sum + Number(cost), 0)),
    pendingDeviceCount: 0,
    lines: [],
    lineCount: changes.lines?.length || 1,
    ...changes,
  };
}

/** What Kemang has just before the count of the Sunday, and what that finds. */
export const shelf = [
  { ...level(water, "48", { averageCostAmount: "3500" }), counted: "47" },
  { ...level(beans, "4250", { averageCostAmount: "260" }), counted: "4100" },
  { ...level(cup, "476", { averageCostAmount: "850" }), counted: "480" },
  { ...level(palmSugar, "2650", { averageCostAmount: "45" }), counted: "2600" },
  { ...level(milk, "13800", { averageCostAmount: "18" }), counted: "13800" },
  { ...level(bottledTea, "30", { averageCostAmount: "5200" }), counted: "30" },
];

export const weeklyCount = stockCount({
  pendingDeviceCount: 1,
  lines: shelf.map(({ counted, ...recorded }) => countLine(recorded, counted)),
});

/** The counts of Kemang, the newest first. */
export const counts = [
  weeklyCount,
  stockCount({
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d02",
    countedBy: budi.id,
    countedAt: "2026-12-13T14:40:00.000Z",
    businessDate: "2026-12-13",
    totalDifferenceCostAmount: "-18200",
    lineCount: 12,
  }),
  stockCount({
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d03",
    name: "Opname akhir bulan",
    countedAt: "2026-11-30T15:05:00.000Z",
    businessDate: "2026-11-30",
    totalDifferenceCostAmount: "6500",
    lineCount: 34,
  }),
  stockCount({
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d04",
    name: "Cek cup dan sedotan",
    countedBy: budi.id,
    countedAt: "2026-11-27T08:10:00.000Z",
    businessDate: "2026-11-27",
    lineCount: 2,
  }),
];

/** What the API answers at the address of the levels: one page of what fits. */
export function listLevels(stored: StockLevel[], { searchParams }: URL) {
  const search = searchParams.get("search")?.toLowerCase() ?? "";
  const status = searchParams.get("status") ?? "all";
  return pageOf(
    stored.filter(
      ({ itemName, isLow, isNegative }) =>
        itemName.toLowerCase().includes(search) &&
        (status !== "negative" || isNegative) &&
        (status !== "low" || isLow || isNegative),
    ),
    searchParams,
  );
}

/** The same for what runs low or is below zero. */
export function listAlerts(stored: StockLevel[], { searchParams }: URL) {
  const rows = stored
    .filter(({ isLow, isNegative }) => isLow || isNegative)
    .map(
      ({
        isStocked,
        averageCostAmount,
        unitCostAmount,
        updatedAt,
        ...level
      }): StockAlert => ({
        ...level,
        isIngredient: items.some(
          ({ id, isIngredient }) => id === level.itemId && isIngredient,
        ),
      }),
    );
  return pageOf(rows, searchParams);
}

/** The same for the changes, in parts of `limit`. */
export function listMovements(
  stored: StockMovement[],
  { searchParams }: URL,
  limit?: number,
) {
  const itemId = searchParams.get("itemId");
  const type = searchParams.get("type");
  const rows = stored.filter(
    (row) =>
      (itemId === null || row.itemId === itemId) &&
      (type === null || row.type === type),
  );
  return partOf(rows, searchParams, limit);
}

/** The same for the counts, which the list has without their lines. */
export function listCounts(
  stored: StockCount[],
  { searchParams }: URL,
  limit?: number,
) {
  const rows = stored.map((count) => ({ ...count, lines: [] }));
  return partOf(rows, searchParams, limit);
}

/** The rows of the dates. A cursor is the place of the first row of a part. */
export function partOf<Row extends { businessDate: string }>(
  stored: Row[],
  searchParams: URLSearchParams,
  limit = Number(searchParams.get("limit") ?? 50),
) {
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "9999";
  const rows = stored.filter(
    ({ businessDate }) => from <= businessDate && businessDate <= to,
  );
  const end = Number(searchParams.get("cursor") ?? 0) + limit;
  const hasMore = rows.length > end;
  return {
    result: rows.slice(end - limit, end),
    meta: { hasMore, ...(hasMore && { nextCursor: String(end) }) },
  };
}

function pageOf<Row>(rows: Row[], searchParams: URLSearchParams) {
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 50);
  return {
    result: rows.slice((page - 1) * pageSize, page * pageSize),
    meta: { page, pageSize, total: rows.length },
  };
}
