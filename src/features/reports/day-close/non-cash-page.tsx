import { CreditCardIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { BackLink } from "../../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { Checkbox } from "../../../components/ui/checkbox/checkbox.tsx";
import { EmptyState } from "../../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../../components/ui/empty-state/no-results.tsx";
import { Pagination } from "../../../components/ui/pagination/pagination.tsx";
import { SearchField } from "../../../components/ui/search-field/search-field.tsx";
import { Select } from "../../../components/ui/select/select.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatWeekdayDate } from "../../../lib/format.ts";
import { hasFailed, useRetry } from "../../../lib/query-state.ts";
import { DayFrame } from "./day-frame.tsx";
import { type DayAddress, useDay } from "./day-query.ts";
import styles from "./non-cash-page.module.css";
import { type PaymentFilters, paymentsQuery } from "./payments-query.ts";
import { PaymentsTable } from "./payments-table.tsx";

const messages = defineMessages({
  title: {
    id: "reports.nonCash.title",
    defaultMessage: "Pembayaran non-tunai",
  },
  search: {
    id: "reports.nonCash.search",
    defaultMessage: "Cari no. referensi",
  },
  tender: { id: "reports.nonCash.tender", defaultMessage: "Metode" },
  allTenders: {
    id: "reports.nonCash.allTenders",
    defaultMessage: "Semua metode",
  },
  noReference: {
    id: "reports.nonCash.noReference",
    defaultMessage: "Hanya tanpa no. referensi",
  },
  withoutCash: {
    id: "reports.nonCash.withoutCash",
    defaultMessage: "tunai tidak ditampilkan",
  },
  failed: {
    id: "reports.nonCash.failed",
    defaultMessage: "Pembayaran non-tunai belum bisa dibuka",
  },
  notFoundTitle: {
    id: "reports.nonCash.notFoundTitle",
    defaultMessage: "Pembayaran tidak ditemukan",
  },
  notFound: {
    id: "reports.nonCash.notFound",
    defaultMessage: "Tulis nomor referensi selengkapnya, atau ubah filternya.",
  },
  emptyTitle: {
    id: "reports.nonCash.emptyTitle",
    defaultMessage: "Belum ada pembayaran non-tunai",
  },
  empty: {
    id: "reports.nonCash.empty",
    defaultMessage:
      "Pembayaran dengan kartu, QRIS, atau transfer di hari ini tampil di sini.",
  },
});
const subtitleMessage = defineMessage<{ outlet: string; date: string }>({
  id: "reports.nonCash.subtitle",
  defaultMessage:
    "{outlet} · {date}. Cocokkan dengan mutasi bank atau slip EDC.",
});
const countMessage = defineMessage<{ count: number }>({
  id: "reports.nonCash.count",
  defaultMessage: "{count, number} baris",
});

const allTenders = "all";

type NonCashPageProps = {
  session: Session;
  address: DayAddress;
  filters: PaymentFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: PaymentFilters) => void;
};

/** The payments of a day that the owner looks up at the bank or on a slip. */
export function NonCashPage({
  session,
  address,
  filters,
  onFilterChange,
}: NonCashPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const [tickCount, setTickCount] = useState(0);
  const view = useDay(session, address);
  const { day, outlet } = view;
  const payments = useQuery({
    ...paymentsQuery(address, filters),
    enabled: !view.isForeign,
  });
  const haveFailed = hasFailed(payments);
  const { titleRef, retry } = useRetry([
    ...view.failed,
    ...(haveFailed ? [payments] : []),
  ]);

  const date = formatWeekdayDate(intl, address.businessDate, { hasYear: true });
  const { search = "", tenderId, noReference = false, page = 1 } = filters;
  const isFiltered = Boolean(search || tenderId || noReference);
  const total = payments.data?.meta.total ?? 0;
  const rows = payments.data?.result;
  // No rows can also be the answer to the filters of before, or a page after
  // the last one, which the pager leaves by itself.
  const isOutdated = payments.isPlaceholderData || total > 0;
  const shown = rows?.length === 0 && isOutdated ? undefined : rows;

  return (
    <DayFrame
      view={view}
      outletId={address.outletId}
      backLink={
        <BackLink
          to="/reports/day-close/$outletId/$businessDate"
          params={address}
        >
          {date}
        </BackLink>
      }
      title={intl.formatMessage(messages.title)}
      titleId={titleId}
      titleRef={titleRef}
      subtitle={
        outlet ? (
          intl.formatMessage(subtitleMessage, { outlet: outlet.name, date })
        ) : (
          <SkeletonBar width={320} />
        )
      }
      onRetry={() => void retry()}
    >
      <PendingStatus isPending={!outlet || (!haveFailed && (!day || !shown))} />
      <Toolbar
        end={
          haveFailed || !shown
            ? undefined
            : intl.formatMessage(countMessage, { count: total })
        }
      >
        <div className={styles.search}>
          <SearchField
            // A text typed just before a tick is still to be sent, and would
            // take the tick off again.
            key={tickCount}
            label={intl.formatMessage(messages.search)}
            value={search}
            onChange={(text) =>
              onFilterChange(
                // No payment has a number and none.
                text
                  ? { search: text, noReference: undefined }
                  : { search: undefined },
              )
            }
          />
        </div>
        <div className={styles.tender}>
          <Select
            label={intl.formatMessage(messages.tender)}
            value={tenderId ?? allTenders}
            onChange={(id) =>
              onFilterChange({ tenderId: id === allTenders ? undefined : id })
            }
            isDisabled={!day}
            options={[
              { id: allTenders, name: intl.formatMessage(messages.allTenders) },
              ...toTenderOptions(),
            ]}
          />
        </div>
        <Checkbox
          label={intl.formatMessage(messages.noReference)}
          value={noReference}
          onChange={(isOn) => {
            if (isOn) setTickCount((count) => count + 1);
            onFilterChange(
              isOn
                ? { noReference: true, search: undefined }
                : { noReference: undefined },
            );
          }}
        />
      </Toolbar>
      {haveFailed ? (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={payments.error}
          isRetrying={payments.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        renderList()
      )}
    </DayFrame>
  );

  /** What was paid with on this day. The API lists only those. */
  function toTenderOptions() {
    return (day?.tenderTotals ?? [])
      .filter(({ kind }) => kind !== "cash")
      .map((tender) => ({ id: tender.tenderId, name: tender.tenderName }));
  }

  function renderList() {
    return (
      <>
        <PaymentsTable
          aria-labelledby={titleId}
          day={day}
          payments={shown}
          isBusy={!day || !shown || payments.isPlaceholderData}
        >
          {isFiltered ? (
            <NoResults
              title={intl.formatMessage(messages.notFoundTitle)}
              description={intl.formatMessage(messages.notFound)}
              onClear={() => {
                onFilterChange({
                  search: undefined,
                  tenderId: undefined,
                  noReference: undefined,
                });
                titleRef.current?.focus();
              }}
            />
          ) : (
            <EmptyState
              icon={CreditCardIcon}
              title={intl.formatMessage(messages.emptyTitle)}
              headingLevel={2}
              description={intl.formatMessage(messages.empty)}
            />
          )}
        </PaymentsTable>
        {/* Without a total every page but the first would be past the end. */}
        {payments.data && (
          <Pagination
            page={page}
            total={total}
            note={intl.formatMessage(messages.withoutCash)}
            onChange={(next) => onFilterChange({ page: next })}
          />
        )}
      </>
    );
  }
}
