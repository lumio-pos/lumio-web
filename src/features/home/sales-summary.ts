import { queryOptions, type UseQueryResult } from "@tanstack/react-query";
import {
  getGetSalesSummaryReportQueryKey,
  getSalesSummaryReport,
} from "../../lib/api/generated/endpoints.ts";
import type {
  SalesSummaryReport,
  SalesSummaryRow,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  addDays,
  businessDateAt,
  todayRange,
} from "../../lib/business-date.ts";
import { outletScope } from "../../lib/outlets.ts";
import type { HomeOutlet } from "./outlets.ts";

/**
 * The sales of every outlet on the days that the page can show. Give it the
 * clock of each render, because the range moves on at midnight.
 */
export function salesSummaryQuery(session: Session, now: Date) {
  const dateInJakarta = businessDateAt(now, {
    timeZone: "Asia/Jakarta",
    businessDayCutoff: "00:00",
  });
  // One range for all, so the request does not wait for the list of outlets.
  // Whatever its zone and cut-off, an outlet is on this date, the one before or
  // the one after, and the page goes back seven days from there. The last day
  // on both sides is for a browser with a wrong clock.
  const params = {
    businessDateFrom: addDays(dateInJakarta, -9),
    businessDateTo: addDays(dateInJakarta, 2),
  };
  return queryOptions({
    queryKey: [
      ...getGetSalesSummaryReportQueryKey(params),
      outletScope(session),
    ],
    queryFn: async ({ signal }) =>
      (await getSalesSummaryReport(params, { signal })).result,
    staleTime: 60 * 1000,
  });
}

/** The props of each part of the page that shows sales. */
export type SalesProps = {
  sales: UseQueryResult<SalesSummaryReport>;
  /** Those in view. Only the tiles do without any. Undefined while they load. */
  outlets: HomeOutlet[] | undefined;
};

/** Whether the outlets have a sale or a refund on any day of the report. */
export function hasSales(
  rows: SalesSummaryRow[],
  outlets: HomeOutlet[],
): boolean {
  return rows.some(({ outletId }) => outlets.some(({ id }) => id === outletId));
}

export type SalesSum = {
  /** Below zero when more was paid back than sold. */
  netAmount: number;
  refundAmount: number;
  salesCount: number;
  /** Net sales for each sale in whole rupiah, 0 without a sale. */
  averageAmount: number;
};

/**
 * The sales of the outlets together, each on the day that is `daysAgo` before
 * its own today. Outlets can be on different dates, and a sum by date would add
 * the today of one to the yesterday of another.
 */
export function sumSales(
  rows: SalesSummaryRow[],
  outlets: HomeOutlet[],
  { daysAgo }: { daysAgo: number },
): SalesSum {
  const dates = new Map(
    outlets.map(({ id, today }) => [id, addDays(today, -daysAgo)]),
  );
  let netAmount = 0;
  let refundAmount = 0;
  let salesCount = 0;
  for (const { outletId, businessDate, totals } of rows) {
    if (dates.get(outletId) !== businessDate) continue;
    netAmount += totals.totalAmount - totals.refundAmount;
    refundAmount += totals.refundAmount;
    salesCount += totals.salesCount;
  }
  const averageAmount =
    salesCount === 0 ? 0 : Math.round(netAmount / salesCount);
  return { netAmount, refundAmount, salesCount, averageAmount };
}

/**
 * The net sales and their number on the last seven days, today last. While the
 * outlets are on different dates, a day carries the date of those that are
 * furthest behind. Needs at least one outlet.
 */
export function sumLastSevenDays(
  rows: SalesSummaryRow[],
  outlets: HomeOutlet[],
) {
  const { from: today } = todayRange(outlets);
  const days = [6, 5, 4, 3, 2, 1, 0].map((daysAgo) => {
    const { netAmount, salesCount } = sumSales(rows, outlets, { daysAgo });
    return { date: addDays(today, -daysAgo), netAmount, salesCount };
  });
  const totalAmount = days.reduce((sum, { netAmount }) => sum + netAmount, 0);
  return { days, totalAmount };
}
