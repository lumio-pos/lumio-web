import { useInfiniteQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { NoResults } from "../../../components/ui/empty-state/no-results.tsx";
import { LoadMore } from "../../../components/ui/load-more/load-more.tsx";
import { Select } from "../../../components/ui/select/select.tsx";
import type { RefundSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { NoRecords } from "../no-records.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "../report-frame.tsx";
import { type ReportFilters, useReportView } from "../report-view.ts";
import { reasonMessages, refundReasons } from "../transactions/labels.ts";
import { MethodSelect } from "../transactions/method-select.tsx";
import styles from "./refunds-page.module.css";
import { refundsQuery } from "./refunds-query.ts";
import { RefundsTable } from "./refunds-table.tsx";

const messages = defineMessages({
  failed: {
    id: "reports.refunds.failed",
    defaultMessage: "Daftar refund belum bisa dibuka",
  },
  reasons: { id: "reports.refunds.reasons", defaultMessage: "Alasan" },
  allReasons: {
    id: "reports.refunds.allReasons",
    defaultMessage: "Semua alasan",
  },
  none: {
    id: "reports.refunds.none",
    defaultMessage: "Belum ada refund di rentang ini",
  },
  notFoundTitle: {
    id: "reports.refunds.notFound.title",
    defaultMessage: "Refund tidak ditemukan",
  },
  notFound: {
    id: "reports.refunds.notFound",
    defaultMessage: "Ubah atau hapus filternya, atau pilih tanggal lain.",
  },
});

type RefundFilters = ReportFilters & {
  reason?: RefundSummary["reason"];
  method?: RefundSummary["kind"];
};

type RefundsPageProps = Pick<ReportPageProps, "session"> & {
  filters: RefundFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: RefundFilters) => void;
};

/** Every refund, to see how much went back, by whom and why. */
export function RefundsPage({
  session,
  filters,
  onFilterChange,
}: RefundsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const { params, range, outletList } = view;
  const { reason, method } = filters;
  const refunds = useInfiniteQuery(
    refundsQuery(session, params && { ...params, reason, tenderKind: method }),
  );

  const rows = refunds.data?.pages.flatMap(({ result }) => result);
  // No refund with the filter of before says nothing about the one of now.
  const isWaiting = !rows || (rows.length === 0 && refunds.isPlaceholderData);

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={refunds}
      failedTitle={intl.formatMessage(messages.failed)}
      toolbar={
        <Toolbar>
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
          <div className={styles.reason}>
            <Select
              label={intl.formatMessage(messages.reasons)}
              value={reason ?? "all"}
              onChange={(id) =>
                onFilterChange({
                  reason: refundReasons.find((each) => each === id),
                })
              }
              options={[
                { id: "all", name: intl.formatMessage(messages.allReasons) },
                ...refundReasons.map((each) => ({
                  id: each,
                  name: intl.formatMessage(reasonMessages[each]),
                })),
              ]}
            />
          </div>
          <MethodSelect
            method={method}
            onChange={(kind) => onFilterChange({ method: kind })}
          />
        </Toolbar>
      }
    >
      <RefundsTable
        aria-labelledby={titleId}
        refunds={isWaiting ? undefined : rows}
        isBusy={isWaiting || refunds.isPlaceholderData}
        outlets={outletList.data ?? []}
        hasOutletNames={!params?.outletId && session.outletIds.length > 1}
        hasDates={range?.from !== range?.to}
      >
        {reason || method ? (
          <NoResults
            title={intl.formatMessage(messages.notFoundTitle)}
            description={intl.formatMessage(messages.notFound)}
            onClear={() => {
              onFilterChange({ reason: undefined, method: undefined });
              document.getElementById(titleId)?.focus();
            }}
          />
        ) : (
          <NoRecords
            title={intl.formatMessage(messages.none)}
            datesRef={datesRef}
          />
        )}
      </RefundsTable>
      {!isWaiting && rows.length > 0 && (
        <LoadMore
          hasMore={refunds.hasNextPage}
          isLoading={refunds.isFetchingNextPage}
          hasFailed={refunds.isFetchNextPageError}
          onLoadMore={() => void refunds.fetchNextPage()}
        />
      )}
    </ReportFrame>
  );
}
