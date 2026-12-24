import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "../report-frame.tsx";
import { useReportView } from "../report-view.ts";
import { daysQuery } from "./days-query.ts";
import { DaysTable } from "./days-table.tsx";

const messages = defineMessages({
  failed: {
    id: "reports.days.failed",
    defaultMessage: "Tutup hari belum bisa dibuka",
  },
  hint: {
    id: "reports.days.hint",
    defaultMessage:
      "Hari yang belum lengkap bisa berubah setelah tablet sinkron.",
  },
});

/** The business days of one outlet, to see which of them can still change. */
export function DaysPage({
  session,
  filters,
  onFilterChange,
}: ReportPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const view = useReportView(session, filters, { isAboutOneOutlet: true });
  const days = useQuery(daysQuery(view));

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={days}
      failedTitle={intl.formatMessage(messages.failed)}
      toolbar={
        <Toolbar end={intl.formatMessage(messages.hint)}>
          <ReportDates view={view} onFilterChange={onFilterChange} />
        </Toolbar>
      }
    >
      <DaysTable aria-labelledby={titleId} outletDays={days.data} />
    </ReportFrame>
  );
}
