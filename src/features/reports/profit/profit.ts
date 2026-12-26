import { queryOptions, skipToken } from "@tanstack/react-query";
import {
  getGetProfitReportQueryKey,
  getProfitReport,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  ProfitReport,
  ProfitTotals,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { addDays } from "../../../lib/business-date.ts";
import { outletScope } from "../../../lib/outlets.ts";
import { roundProfit } from "../gross-profit.ts";
import type { ReportView } from "../report-view.ts";

export function profitQuery(session: Session, { params }: ReportView) {
  return queryOptions({
    queryKey: [...getGetProfitReportQueryKey(params), outletScope(session)],
    queryFn: params
      ? async ({ signal }) => (await getProfitReport(params, { signal })).result
      : skipToken,
    staleTime: 60 * 1000,
  });
}

/** In whole rupiah. Each line adds up: sales to gross to net profit. */
export type ProfitFigures = {
  sales: number;
  /** Of the sales. Its cost is unknown, so it is in no profit. */
  uncosted: number;
  cost: number;
  gross: number;
  drawer: number;
  entered: number;
  net: number;
};

export function toFigures(totals: ProfitTotals): ProfitFigures {
  const { uncosted, cost, profit } = roundProfit({
    uncosted: totals.uncostedAmount,
    cost: Number(totals.costAmount),
    profit: Number(totals.grossProfitAmount),
  });
  return {
    sales: totals.netSalesExcludingTaxAmount,
    uncosted,
    cost,
    gross: profit,
    drawer: totals.drawerExpenseAmount,
    entered: totals.enteredExpenseAmount,
    // Half a rupiah goes up, as in the gross profit.
    net: Math.round(Number(totals.netProfitAmount)),
  };
}

const nothing: ProfitFigures = {
  sales: 0,
  uncosted: 0,
  cost: 0,
  gross: 0,
  drawer: 0,
  entered: 0,
  net: 0,
};

export type ProfitDay = { date: string; figures: ProfitFigures };

/**
 * One line for each date of the report, the latest first. The API has no row for
 * a date without a sale, a refund or a cost.
 */
export function toDays(report: ProfitReport): ProfitDay[] {
  const { businessDateFrom: from, businessDateTo: to, rows } = report;
  const totals = new Map(rows.map((row) => [row.businessDate, row.totals]));
  const days: ProfitDay[] = [];
  for (let date = to; date >= from; date = addDays(date, -1)) {
    const found = totals.get(date);
    days.push({ date, figures: found ? toFigures(found) : nothing });
  }
  return days;
}
