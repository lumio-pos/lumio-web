import { PackageIcon, PlusIcon } from "@phosphor-icons/react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DateRangeFilter } from "../../components/date-range-filter.tsx";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { LoadMore } from "../../components/ui/load-more/load-more.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { businessDateAt } from "../../lib/business-date.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { CountsTable } from "./counts-table.tsx";
import styles from "./counts.module.css";
import { NoOutlet } from "./no-outlet.tsx";
import { useStaffNames } from "./staff-names.ts";
import { StockHeader } from "./stock-header.tsx";
import { type CountFilters, countsQuery } from "./stock-queries.ts";
import { useStockOutlet } from "./use-stock-outlet.ts";

const messages = defineMessages({
  documentTitle: {
    id: "stock.counts.documentTitle",
    defaultMessage: "Opname · Lumio",
  },
  start: { id: "stock.counts.start", defaultMessage: "Mulai opname" },
  dates: { id: "stock.counts.dates", defaultMessage: "Hari bisnis" },
  allDates: {
    id: "stock.counts.allDates",
    defaultMessage: "Semua tanggal",
  },
  hint: {
    id: "stock.counts.hint",
    defaultMessage:
      "Opname mengganti stok tercatat dengan jumlah yang dihitung di rak.",
  },
  failed: {
    id: "stock.counts.failed",
    defaultMessage: "Daftar opname belum bisa dibuka",
  },
  empty: { id: "stock.counts.empty", defaultMessage: "Belum ada opname" },
  emptyDescription: {
    id: "stock.counts.emptyDescription",
    defaultMessage: "Hitung barang di rak untuk mencocokkan stok tercatat.",
  },
  notFound: {
    id: "stock.counts.notFound",
    defaultMessage: "Opname tidak ditemukan",
  },
  noneFiltered: {
    id: "stock.counts.noneFiltered",
    defaultMessage: "Tidak ada opname dengan filter ini.",
  },
});

type CountsPageProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
  filters: CountFilters;
  onOutletChange: (outletId: string | undefined) => void;
  onFilterChange: (changes: CountFilters) => void;
};

/** Every stock count of an outlet, and the way to a new one. */
export function CountsPage({
  session,
  outletId,
  filters,
  onOutletChange,
  onFilterChange,
}: CountsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const { outletList, outlets, outlet, isForeign } = useStockOutlet(
    session,
    outletId,
  );
  const today = outlet && businessDateAt(new Date(), outlet);
  const range = today === undefined ? undefined : toRange(filters, today);
  const counts = useInfiniteQuery({
    ...countsQuery(outlet?.id ?? "", {
      businessDateFrom: range?.from,
      businessDateTo: range?.to,
    }),
    enabled: outlet !== undefined,
  });
  const names = useStaffNames(session);
  const failed = [outletList, counts].find(hasFailed);
  const { titleRef, retry } = useRetry([failed ?? counts]);

  const rows = counts.data?.pages.flatMap(({ result }) => result);
  // No count with the dates of before says nothing about those of now.
  const isWaiting = !rows || (rows.length === 0 && counts.isPlaceholderData);
  const isEmpty = !isWaiting && rows.length === 0 && !range;
  const start = session.permissions.includes("stock.manage") && (
    <ButtonLink
      to="/stock/counts/new"
      search={{ outletId: outlet?.id ?? outletId }}
      icon={<PlusIcon />}
      unavailableReason={readOnlyReason(intl, session)}
    >
      <FormattedMessage {...messages.start} />
    </ButtonLink>
  );

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <StockHeader
        ref={titleRef}
        session={session}
        titleId={titleId}
        outletId={outletId}
        outlets={outlets}
        outlet={outlet}
        onOutletChange={onOutletChange}
        // From the start, so that nothing moves when the rest comes.
        actions={!isForeign && outlets?.length !== 0 && !isEmpty && start}
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (isForeign) {
      return <NoOutletAccess hasOtherOutlets={(outlets?.length ?? 0) > 1} />;
    }
    if (failed) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={failed.error}
          isRetrying={failed.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (outlets?.length === 0) return <NoOutlet />;
    return (
      <>
        <PendingStatus isPending={isWaiting} />
        <Toolbar end={intl.formatMessage(messages.hint)}>
          <div className={styles.dates}>
            {today !== undefined && (
              <DateRangeFilter
                label={intl.formatMessage(messages.dates)}
                value={range}
                onChange={(next) =>
                  onFilterChange({ from: next?.from, to: next?.to })
                }
                today={{ from: today, to: today }}
                allLabel={intl.formatMessage(messages.allDates)}
              />
            )}
          </div>
        </Toolbar>
        <CountsTable
          aria-labelledby={titleId}
          counts={isWaiting ? undefined : rows}
          outlet={outlet}
          canViewCosts={session.permissions.includes("costs.view")}
          names={names}
          isBusy={isWaiting || counts.isPlaceholderData}
        >
          {isEmpty ? (
            <EmptyState
              icon={PackageIcon}
              title={intl.formatMessage(messages.empty)}
              headingLevel={2}
              description={intl.formatMessage(messages.emptyDescription)}
              action={start}
            />
          ) : (
            <NoResults
              title={intl.formatMessage(messages.notFound)}
              description={intl.formatMessage(messages.noneFiltered)}
              onClear={() => {
                onFilterChange({ from: undefined, to: undefined });
                titleRef.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </CountsTable>
        {!isWaiting && rows.length > 0 && (
          <LoadMore
            hasMore={counts.hasNextPage}
            isLoading={counts.isFetchingNextPage}
            hasFailed={counts.isFetchNextPageError}
            onLoadMore={() => void counts.fetchNextPage()}
          />
        )}
      </>
    );
  }
}

/** All dates, unless the address has some that can be. */
function toRange({ from, to }: CountFilters, today: string) {
  const isPossible =
    from !== undefined && to !== undefined && from <= to && to <= today;
  return isPossible ? { from, to } : undefined;
}
