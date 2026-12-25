import { queryOptions, skipToken } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListItemSalesReportQueryKey,
  listItemSalesReport,
} from "../../lib/api/generated/endpoints.ts";
import type {
  ItemSalesRow,
  ListItemSalesReportParams,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../lib/outlets.ts";
import {
  addProfit,
  costScope,
  type GrossProfit,
  readProfit,
} from "./gross-profit.ts";
import type { ReportView } from "./report-view.ts";

export function itemSalesQuery(
  session: Session,
  { params }: Pick<ReportView, "params">,
) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListItemSalesReportQueryKey(params),
      "products",
      outletScope(session),
      costScope(session),
    ],
    queryFn: params ? ({ signal }) => readProducts(params, signal) : skipToken,
    staleTime: 60 * 1000,
  });
}

type ItemSales = {
  /** False when the report is too long to be added up in the browser. */
  isComplete: boolean;
  /** None without every line, because a sum of some would rank them wrongly. */
  products: ProductSales[];
  /** None without every line either. */
  passThroughDays: PassThroughDay[];
};

/** The report has a line for each product, outlet and date. */
async function readProducts(
  params: ListItemSalesReportParams,
  signal: AbortSignal,
): Promise<ItemSales> {
  const { rows, isComplete } = await readAllPages(
    (page) =>
      listItemSalesReport(
        // By amount, a sale could move a line to another page during the read.
        { ...params, ...page, sort: "businessDate" },
        { signal },
      ),
    { needsAll: true, maxPages: 20 },
  );
  if (!isComplete) return { isComplete, products: [], passThroughDays: [] };
  const lines = dropRepeated(rows);
  return {
    isComplete,
    products: sumByProduct(lines),
    passThroughDays: sumPassThroughByDay(lines),
  };
}

export type ProductSales = {
  itemId: string;
  /** Empty when no till sent a name. */
  name: string;
  quantity: number;
  /** Before discounts, and refunds are not taken off. */
  itemsAmount: number;
  discountAmount: number;
  /** What the shop only hands on for a service, less what came back. */
  passThroughAmount: number;
  /** After refunds. Undefined for a role that does not see costs. */
  profit: GrossProfit | undefined;
};

/**
 * One line for each product, over all outlets and dates, the highest sales
 * first. The lines stand in the order of their dates, and a product takes the
 * last name that a till sent.
 */
export function sumByProduct(lines: ItemSalesRow[]): ProductSales[] {
  const products = new Map<string, ProductSales>();
  for (const line of lines) {
    const sum = products.get(line.itemId);
    products.set(line.itemId, {
      itemId: line.itemId,
      name: line.itemName.trim() || (sum?.name ?? ""),
      quantity: (sum?.quantity ?? 0) + line.quantity,
      itemsAmount: (sum?.itemsAmount ?? 0) + line.itemsAmount,
      discountAmount: (sum?.discountAmount ?? 0) + line.discountAmount,
      passThroughAmount: (sum?.passThroughAmount ?? 0) + line.passThroughAmount,
      profit: addProfit(sum?.profit, readProfit(line)),
    });
  }
  return [...products.values()].sort(
    (a, b) =>
      b.itemsAmount - a.itemsAmount || a.name.localeCompare(b.name, "id"),
  );
}

export type PassThroughDay = {
  date: string;
  itemId: string;
  /** Empty when no till sent a name. */
  name: string;
  /** Below zero when more came back than was handed on. */
  amount: number;
};

/**
 * One line for each service and date with such money, over all outlets. The
 * latest date stands first, and on a date the highest amount.
 */
export function sumPassThroughByDay(lines: ItemSalesRow[]): PassThroughDay[] {
  const days = new Map<string, PassThroughDay>();
  for (const line of lines) {
    const { businessDate: date, itemId } = line;
    const key = `${date} ${itemId}`;
    const sum = days.get(key);
    days.set(key, {
      date,
      itemId,
      name: line.itemName.trim() || (sum?.name ?? ""),
      amount: (sum?.amount ?? 0) + line.passThroughAmount,
    });
  }
  return [...days.values()]
    .filter(({ amount }) => amount !== 0)
    .sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
}

/**
 * A sale during the read can push a line on to the next page, where it comes a
 * second time. The last one stays.
 */
export function dropRepeated(rows: ItemSalesRow[]): ItemSalesRow[] {
  const lines = new Map(
    rows.map((row) => [
      `${row.businessDate} ${row.outletId} ${row.itemId}`,
      row,
    ]),
  );
  return [...lines.values()];
}
