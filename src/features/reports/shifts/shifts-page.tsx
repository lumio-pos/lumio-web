import { useInfiniteQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { NoResults } from "../../../components/ui/empty-state/no-results.tsx";
import { LoadMore } from "../../../components/ui/load-more/load-more.tsx";
import { Select } from "../../../components/ui/select/select.tsx";
import { NoRecords } from "../no-records.tsx";
import { shiftColumns } from "../day-close/shift-cells.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "../report-frame.tsx";
import { type ReportFilters, useReportView } from "../report-view.ts";
import { type Difference, differences } from "./differences.ts";
import styles from "./shifts-page.module.css";
import { shiftsQuery } from "./shifts-query.ts";
import { ShiftsTable } from "./shifts-table.tsx";

const messages = defineMessages({
  failed: {
    id: "reports.shiftList.failed",
    defaultMessage: "Daftar shift belum bisa dibuka",
  },
  all: { id: "reports.shiftList.all", defaultMessage: "Semua shift" },
  some: { id: "reports.shiftList.some", defaultMessage: "Ada selisih" },
  none: { id: "reports.shiftList.none", defaultMessage: "Kas cocok" },
  empty: {
    id: "reports.shiftList.empty",
    defaultMessage: "Belum ada shift di rentang ini",
  },
  notFoundTitle: {
    id: "reports.shiftList.notFound.title",
    defaultMessage: "Tidak ada shift yang sesuai",
  },
  notFound: {
    id: "reports.shiftList.notFound",
    defaultMessage:
      "Shift yang masih buka atau ditutup tanpa hitungan kas tidak ikut di filter ini.",
  },
});

type ShiftFilters = ReportFilters & {
  difference?: Difference;
};

type ShiftsPageProps = Pick<ReportPageProps, "session"> & {
  filters: ShiftFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: ShiftFilters) => void;
};

/** The shifts of several days and outlets, to find those with a difference. */
export function ShiftsPage({
  session,
  filters,
  onFilterChange,
}: ShiftsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const { difference } = filters;
  const shifts = useInfiniteQuery(
    shiftsQuery(
      session,
      view.params && {
        ...view.params,
        hasCashDifference: difference && difference === "some",
      },
    ),
  );

  const rows = shifts.data?.pages.flatMap(({ result }) => result);
  // No shift with the filter of before says nothing about the one of now.
  const isWaiting = !rows || (rows.length === 0 && shifts.isPlaceholderData);

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={shifts}
      failedTitle={intl.formatMessage(messages.failed)}
      toolbar={
        <Toolbar>
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
          <div className={styles.difference}>
            <Select
              label={intl.formatMessage(shiftColumns.difference)}
              value={difference ?? "all"}
              onChange={(id) =>
                onFilterChange({
                  difference: differences.find((each) => each === id),
                })
              }
              options={[
                { id: "all", name: intl.formatMessage(messages.all) },
                ...differences.map((each) => ({
                  id: each,
                  name: intl.formatMessage(messages[each]),
                })),
              ]}
            />
          </div>
        </Toolbar>
      }
    >
      <ShiftsTable
        aria-labelledby={titleId}
        shifts={isWaiting ? undefined : rows}
        isBusy={isWaiting || shifts.isPlaceholderData}
        outlets={view.outletList.data ?? []}
        hasOutletNames={!filters.outletId && session.outletIds.length > 1}
      >
        {difference ? (
          <NoResults
            title={intl.formatMessage(messages.notFoundTitle)}
            description={intl.formatMessage(messages.notFound)}
            onClear={() => {
              onFilterChange({ difference: undefined });
              document.getElementById(titleId)?.focus();
            }}
          />
        ) : (
          <NoRecords
            title={intl.formatMessage(messages.empty)}
            datesRef={datesRef}
          />
        )}
      </ShiftsTable>
      {!isWaiting && rows.length > 0 && (
        <LoadMore
          hasMore={shifts.hasNextPage}
          isLoading={shifts.isFetchingNextPage}
          hasFailed={shifts.isFetchNextPageError}
          onLoadMore={() => void shifts.fetchNextPage()}
        />
      )}
    </ReportFrame>
  );
}
