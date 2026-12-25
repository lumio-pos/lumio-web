import { queryOptions, skipToken } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListItemSalesReportQueryKey,
  getListItemSalesTotalsQueryKey,
  listItemSalesReport,
  listItemSalesTotals,
} from "../../lib/api/generated/endpoints.ts";
import type {
  ItemSalesRow,
  ItemSalesTotal,
  ListItemSalesReportParams,
  ListItemSalesTotalsParams,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../lib/outlets.ts";
import { costScope, type GrossProfit, readProfit } from "./gross-profit.ts";
import type { ReportView } from "./report-view.ts";

type Params = Pick<ReportView, "params">;

/** Ends a read of more lines than the browser should ask for one by one. */
const readOptions = { needsAll: true, maxPages: 20 };

export function itemSalesQuery(session: Session, { params }: Params) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListItemSalesTotalsQueryKey(params),
      "products",
      outletScope(session),
      costScope(session),
    ],
    queryFn: params ? ({ signal }) => readProducts(params, signal) : skipToken,
    staleTime: 60 * 1000,
  });
}

type ItemSales = {
  /** False when there are too many products to be read. */
  isComplete: boolean;
  /** None without every product, because the extra columns depend on all. */
  products: ProductSales[];
};

/** The report has a line for each product, over all outlets and dates. */
async function readProducts(
  params: ListItemSalesTotalsParams,
  signal: AbortSignal,
): Promise<ItemSales> {
  const { rows, isComplete } = await readAllPages(
    (page) =>
      listItemSalesTotals(
        // Goods all have 0 here and stand by their ids. By amount, a sale could
        // move a product to a page that was read already.
        { ...params, ...page, sort: "passThroughAmount" },
        { signal },
      ),
    readOptions,
  );
  if (!isComplete) return { isComplete, products: [] };
  return {
    isComplete,
    products: rankProducts(dropRepeated(rows, ({ itemId }) => itemId)),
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

/** The highest sales first, and equal ones by name. */
export function rankProducts(totals: ItemSalesTotal[]): ProductSales[] {
  return totals
    .map((total) => ({
      itemId: total.itemId,
      name: total.itemName.trim(),
      quantity: total.quantity,
      itemsAmount: total.itemsAmount,
      discountAmount: total.discountAmount,
      passThroughAmount: total.passThroughAmount,
      profit: readProfit(total),
    }))
    .sort(
      (a, b) =>
        b.itemsAmount - a.itemsAmount || a.name.localeCompare(b.name, "id"),
    );
}

export function passThroughDaysQuery(session: Session, { params }: Params) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListItemSalesReportQueryKey(params),
      "passThroughDays",
      outletScope(session),
    ],
    queryFn: params
      ? ({ signal }) => readPassThroughDays(params, signal)
      : skipToken,
    staleTime: 60 * 1000,
  });
}

type PassThroughDays = {
  /** False when the report is too long to be added up in the browser. */
  isComplete: boolean;
  /** None without every line, because a sum of some would be wrong. */
  days: PassThroughDay[];
};

/** The report has a line for each product, outlet and date. */
async function readPassThroughDays(
  params: ListItemSalesReportParams,
  signal: AbortSignal,
): Promise<PassThroughDays> {
  const { rows, isComplete } = await readAllPages(
    (page) =>
      listItemSalesReport(
        // By amount, a sale could move a line to another page during the read.
        { ...params, ...page, sort: "businessDate" },
        { signal },
      ),
    readOptions,
  );
  if (!isComplete) return { isComplete, days: [] };
  const lines = dropRepeated(
    rows,
    ({ businessDate, outletId, itemId }) =>
      `${businessDate} ${outletId} ${itemId}`,
  );
  return { isComplete, days: sumPassThroughByDay(lines) };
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
export function dropRepeated<Row>(
  rows: Row[],
  keyOf: (row: Row) => string,
): Row[] {
  return [...new Map(rows.map((row) => [keyOf(row), row])).values()];
}
