import { queryOptions, skipToken } from "@tanstack/react-query";
import { type List, readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListItemSalesReportQueryKey,
  listItemSalesReport,
} from "../../lib/api/generated/endpoints.ts";
import type {
  ItemSalesRow,
  ListItemSalesReportParams,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { todayRange } from "../../lib/business-date.ts";
import { outletScope } from "../../lib/outlets.ts";
import type { HomeOutlet } from "./outlets.ts";

const productsShown = 4;

/**
 * The lines that the best sellers of today are worked out from. The API ranks
 * the products of one outlet by itself. For several it has a line for each
 * outlet, so a sum is right only with all lines. Nothing is asked for until the
 * outlets are there.
 */
export function itemSalesQuery(
  session: Session,
  outlets: HomeOutlet[] | undefined,
) {
  const params = outlets && paramsFor(outlets);
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListItemSalesReportQueryKey(params),
      "top",
      outletScope(session),
    ],
    queryFn: params ? ({ signal }) => readLines(params, signal) : skipToken,
    staleTime: 60 * 1000,
  });
}

function paramsFor(outlets: HomeOutlet[]): ListItemSalesReportParams {
  const { from, to } = todayRange(outlets);
  const range = { businessDateFrom: from, businessDateTo: to };
  return outlets.length === 1
    ? { ...range, outletId: outlets[0].id, sort: "-itemsAmount" }
    : // By amount, a sale could move a line to another page during the read.
      { ...range, sort: "businessDate" };
}

async function readLines(
  params: ListItemSalesReportParams,
  signal: AbortSignal,
): Promise<List<ItemSalesRow>> {
  if (params.outletId) {
    const { result } = await listItemSalesReport(
      { ...params, pageSize: productsShown },
      { signal },
    );
    return { rows: result, isComplete: true };
  }
  return readAllPages(
    (page) => listItemSalesReport({ ...params, ...page }, { signal }),
    { needsAll: true },
  );
}

export type TopProduct = {
  itemId: string;
  /** Empty when no till sent a name. */
  name: string;
  quantity: number;
  /** Before discounts, and refunds are not taken off. */
  amount: number;
};

/** The products that sold for the most, each outlet on its own today. */
export function topProducts(
  rows: ItemSalesRow[],
  outlets: HomeOutlet[],
): TopProduct[] {
  const todays = new Map(outlets.map(({ id, today }) => [id, today]));
  // A new line during the read can push one that was read to the next page.
  const lines = new Map(
    rows
      .filter((row) => todays.get(row.outletId) === row.businessDate)
      .map((row) => [`${row.outletId} ${row.itemId}`, row]),
  );
  // Largest first, so a product takes the name that most of it was sold under.
  const largestFirst = [...lines.values()].sort(
    (a, b) => b.itemsAmount - a.itemsAmount,
  );
  const products = new Map<string, TopProduct>();
  for (const { itemId, itemName, quantity, itemsAmount } of largestFirst) {
    const sum = products.get(itemId);
    products.set(itemId, {
      itemId,
      name: sum?.name || itemName.trim(),
      quantity: (sum?.quantity ?? 0) + quantity,
      amount: (sum?.amount ?? 0) + itemsAmount,
    });
  }
  return [...products.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, productsShown);
}
