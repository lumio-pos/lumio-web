import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { formatOutletTime } from "../../../lib/format.ts";
import { NoRecords } from "../no-records.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "../report-frame.tsx";
import { useReportView } from "../report-view.ts";
import { cashSummaryQuery } from "./cash-queries.ts";
import { CashSummaryTable } from "./cash-summary-table.tsx";

const messages = defineMessages({
  failed: {
    id: "reports.cashSummary.failed",
    defaultMessage: "Laporan kas belum bisa dibuka",
  },
  empty: {
    id: "reports.cashSummary.empty",
    defaultMessage: "Belum ada catatan kas di rentang ini",
  },
});
const dataAsOfMessage = defineMessage<{ time: string }>({
  id: "reports.cashSummary.dataAsOf",
  defaultMessage: "Data per {time} · refund tunai tidak termasuk",
});

/** What went in and out of the drawers beside the sales, for each reason. */
export function CashSummaryPage({
  session,
  filters,
  onFilterChange,
}: ReportPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const report = useQuery(cashSummaryQuery(session, view));

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={report}
      failedTitle={intl.formatMessage(messages.failed)}
      toolbar={
        <Toolbar
          end={
            report.data &&
            intl.formatMessage(dataAsOfMessage, {
              time: formatOutletTime(
                intl,
                report.data.dataAsOf,
                view.outlets ?? [],
              ),
            })
          }
        >
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
        </Toolbar>
      }
    >
      <CashSummaryTable
        aria-labelledby={titleId}
        rows={report.data?.rows}
        // With its dates, so that the link still means them tomorrow.
        filters={{ outletId: filters.outletId, ...view.range }}
      >
        <NoRecords
          title={intl.formatMessage(messages.empty)}
          datesRef={datesRef}
        />
      </CashSummaryTable>
    </ReportFrame>
  );
}
