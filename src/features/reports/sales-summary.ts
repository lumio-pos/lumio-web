import { queryOptions, skipToken } from "@tanstack/react-query";
import { defineMessages } from "react-intl";
import {
  getGetSalesSummaryReportQueryKey,
  getSalesSummaryReport,
} from "../../lib/api/generated/endpoints.ts";
import type {
  SalesSummaryReport,
  SalesTotals,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { addDays } from "../../lib/business-date.ts";
import { outletScope } from "../../lib/outlets.ts";
import {
  addProfit,
  costScope,
  type GrossProfit,
  readProfit,
} from "./gross-profit.ts";
import type { ReportView } from "./report-view.ts";

export function salesSummaryQuery(
  session: Session,
  { params }: Pick<ReportView, "params">,
) {
  return queryOptions({
    queryKey: [
      ...getGetSalesSummaryReportQueryKey(params),
      outletScope(session),
      costScope(session),
    ],
    queryFn: params
      ? async ({ signal }) =>
          (await getSalesSummaryReport(params, { signal })).result
      : skipToken,
    staleTime: 60 * 1000,
  });
}

/** The figures of the report that the page shows. */
export type SalesFigures = Pick<
  SalesTotals,
  | "salesCount"
  | "totalAmount"
  | "discountAmount"
  | "refundAmount"
  | "taxAmount"
  | "passThroughAmount"
>;

export const figureNames = defineMessages({
  count: { id: "reports.sales.count", defaultMessage: "Transaksi" },
  gross: { id: "reports.sales.gross", defaultMessage: "Penjualan kotor" },
  discount: { id: "reports.sales.discount", defaultMessage: "Diskon" },
  refund: { id: "reports.sales.refund", defaultMessage: "Refund" },
  tax: { id: "reports.sales.tax", defaultMessage: "PBJT" },
  net: { id: "reports.sales.net", defaultMessage: "Penjualan bersih" },
  passThrough: {
    id: "reports.sales.passThrough",
    defaultMessage: "Uang titipan",
  },
});

/** Below zero when more was paid back than sold. */
export function netAmount({ totalAmount, refundAmount }: SalesFigures): number {
  return totalAmount - refundAmount;
}

/** Net sales for each sale in whole rupiah, 0 without a sale. */
export function averageAmount(figures: SalesFigures): number {
  const { salesCount } = figures;
  return salesCount === 0 ? 0 : Math.round(netAmount(figures) / salesCount);
}

export type SalesDay = {
  date: string;
  figures: SalesFigures;
  /** Undefined for a role that does not see costs, and without a sale. */
  profit: GrossProfit | undefined;
};

/**
 * One line for each date of the report, the latest first. The API has a row for
 * each outlet and date, and none for a date without a sale or a refund.
 */
export function sumByDate(report: SalesSummaryReport): SalesDay[] {
  const { businessDateFrom: from, businessDateTo: to, rows } = report;
  const days: SalesDay[] = [];
  for (let date = to; date >= from; date = addDays(date, -1)) {
    const figures = {
      salesCount: 0,
      totalAmount: 0,
      discountAmount: 0,
      refundAmount: 0,
      taxAmount: 0,
      passThroughAmount: 0,
    };
    let profit: GrossProfit | undefined;
    for (const { businessDate, totals } of rows) {
      if (businessDate !== date) continue;
      figures.salesCount += totals.salesCount;
      figures.totalAmount += totals.totalAmount;
      figures.discountAmount += totals.discountAmount;
      figures.refundAmount += totals.refundAmount;
      figures.taxAmount += totals.taxAmount;
      figures.passThroughAmount += totals.passThroughAmount;
      profit = addProfit(profit, readProfit(totals));
    }
    days.push({ date, figures, profit });
  }
  return days;
}
