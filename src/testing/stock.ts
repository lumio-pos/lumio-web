import type {
  Item,
  Outlet,
  StockAlert,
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

type Quantities = Pick<
  StockLevel,
  "onHand" | "lowStockThreshold" | "averageCostAmount"
>;

/** With the two marks that the API works out. */
export function changeLevel(
  before: Omit<StockLevel, "isLow" | "isNegative">,
  changes: Partial<Quantities>,
): StockLevel {
  const after = { ...before, ...changes };
  const { lowStockThreshold: limit } = after;
  const onHand = Number(after.onHand);
  return {
    ...after,
    isLow: limit !== null && onHand <= Number(limit),
    isNegative: onHand < 0,
  };
}

export function level(
  { id: itemId, name: itemName, unit }: Item,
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
      onHand,
      lowStockThreshold: null,
      averageCostAmount: "0",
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
  { itemId, itemName, outletId }: StockLevel,
  changes: Partial<StockMovement> = {},
): StockMovement {
  return {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8a01",
    outletId,
    itemId,
    itemName,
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
    quantityDelta: "-36",
    totalCostAmount: "-9360",
    staffId: budi.id,
  }),
  change("03", cup, 82, {
    type: "sale",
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
      ({ unit, averageCostAmount, updatedAt, ...alert }): StockAlert => alert,
    );
  return pageOf(rows, searchParams);
}

/** The same for the changes, in parts. A cursor is the place of its first row. */
export function listMovements(
  stored: StockMovement[],
  { searchParams }: URL,
  limit = Number(searchParams.get("limit") ?? 50),
) {
  const itemId = searchParams.get("itemId");
  const type = searchParams.get("type");
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "9999";
  const rows = stored.filter(
    (row) =>
      (itemId === null || row.itemId === itemId) &&
      (type === null || row.type === type) &&
      from <= row.businessDate &&
      row.businessDate <= to,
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
