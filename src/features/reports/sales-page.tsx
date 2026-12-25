import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { formatOutletTime } from "../../lib/format.ts";
import { isIncomplete, readProfit } from "./gross-profit.ts";
import { NoSales } from "./no-sales.tsx";
import { ReportDates } from "./report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "./report-frame.tsx";
import { datesAt, useReportView } from "./report-view.ts";
import { salesSummaryQuery, sumByDate } from "./sales-summary.ts";
import { SalesTable } from "./sales-table.tsx";
import { SalesTiles } from "./sales-tiles.tsx";

const failedMessage = defineMessage({
  id: "reports.sales.failed",
  defaultMessage: "Laporan penjualan belum bisa dibuka",
});
const messages = defineMessages<{
  dataAsOf: { time: string };
  dataAsOfToday: { time: string };
}>({
  dataAsOf: {
    id: "reports.sales.dataAsOf",
    defaultMessage: "Data per {time}",
  },
  dataAsOfToday: {
    id: "reports.sales.dataAsOf.today",
    defaultMessage: "Data per {time} · hari ini masih berjalan",
  },
});

/** The sales of each business day. */
export function SalesPage({
  session,
  filters,
  onFilterChange,
}: ReportPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const { outlets = [] } = view;
  const sales = useQuery(salesSummaryQuery(session, view));
  const report = sales.data;
  // The clock of the server, because the one of a laptop can be wrong.
  const todays = report ? datesAt(new Date(report.dataAsOf), outlets) : [];
  const profit = report && readProfit(report.grandTotals);
  const isEmpty = report?.rows.length === 0;
  const days = report && (isEmpty ? [] : sumByDate(report));

  // Two days can cancel each other out in the total.
  const isProfitIncomplete =
    isIncomplete(profit) ||
    (days ?? []).some((day) => isIncomplete(day.profit));

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={sales}
      failedTitle={intl.formatMessage(failedMessage)}
      csv={isEmpty ? undefined : "sales_summary"}
      toolbar={
        <Toolbar end={describeData()}>
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
        </Toolbar>
      }
    >
      {!isEmpty && (
        <SalesTiles
          total={report?.grandTotals}
          profit={profit}
          isProfitIncomplete={isProfitIncomplete}
          dayCount={days?.length ?? 0}
        />
      )}
      <SalesTable
        aria-labelledby={titleId}
        days={days}
        todays={todays}
        total={report?.grandTotals}
        totalProfit={profit}
        isProfitIncomplete={isProfitIncomplete}
      >
        <NoSales isAboutSeveral={outlets.length > 1} datesRef={datesRef} />
      </SalesTable>
    </ReportFrame>
  );

  function describeData(): string | undefined {
    if (!report) return undefined;
    const { businessDateFrom: from, businessDateTo: to, dataAsOf } = report;
    const isRunning = todays.some((today) => from <= today && today <= to);
    return intl.formatMessage(
      isRunning ? messages.dataAsOfToday : messages.dataAsOf,
      { time: formatOutletTime(intl, dataAsOf, outlets) },
    );
  }
}
