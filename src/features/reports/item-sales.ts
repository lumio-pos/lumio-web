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
import type { ReportView } from "./report-view.ts";

export function itemSalesQuery(session: Session, { params }: ReportView) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListItemSalesReportQueryKey(params),
      "products",
      outletScope(session),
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
  return { isComplete, products: isComplete ? sumByProduct(rows) : [] };
}

export type ProductSales = {
  itemId: string;
  /** Empty when no till sent a name. */
  name: string;
  quantity: number;
  /** Before discounts, and refunds are not taken off. */
  itemsAmount: number;
  discountAmount: number;
};

/**
 * One line for each product, over all outlets and dates, the highest sales
 * first. The rows stand in the order of their dates, and a product takes the
 * last name that a till sent.
 */
export function sumByProduct(rows: ItemSalesRow[]): ProductSales[] {
  // A sale during the read can push a line on to the next page, where it comes
  // a second time.
  const lines = new Map(
    rows.map((row) => [
      `${row.businessDate} ${row.outletId} ${row.itemId}`,
      row,
    ]),
  );
  const products = new Map<string, ProductSales>();
  for (const line of lines.values()) {
    const sum = products.get(line.itemId);
    products.set(line.itemId, {
      itemId: line.itemId,
      name: line.itemName.trim() || (sum?.name ?? ""),
      quantity: (sum?.quantity ?? 0) + line.quantity,
      itemsAmount: (sum?.itemsAmount ?? 0) + line.itemsAmount,
      discountAmount: (sum?.discountAmount ?? 0) + line.discountAmount,
    });
  }
  return [...products.values()].sort(
    (a, b) =>
      b.itemsAmount - a.itemsAmount || a.name.localeCompare(b.name, "id"),
  );
}
