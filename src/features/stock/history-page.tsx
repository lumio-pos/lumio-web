import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { defineMessages, useIntl } from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { Page } from "../../components/layout/page.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { LoadMore } from "../../components/ui/load-more/load-more.tsx";
import type { List } from "../../lib/api/all-pages.ts";
import type {
  Outlet,
  Session,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { addDays, businessDateAt } from "../../lib/business-date.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { HistoryTable } from "./history-table.tsx";
import { HistoryToolbar } from "./history-toolbar.tsx";
import { NoOutlet } from "./no-outlet.tsx";
import { useStaffNames } from "./staff-names.ts";
import { StockActions } from "./stock-actions.tsx";
import { StockHeader } from "./stock-header.tsx";
import {
  allLevelsQuery,
  type HistoryFilters,
  movementsQuery,
} from "./stock-queries.ts";
import { useStockOutlet } from "./use-stock-outlet.ts";

const messages = defineMessages({
  documentTitle: {
    id: "stock.history.documentTitle",
    defaultMessage: "Riwayat stok · Lumio",
  },
  failed: {
    id: "stock.history.failed",
    defaultMessage: "Riwayat stok belum bisa dibuka",
  },
  empty: {
    id: "stock.history.empty",
    defaultMessage: "Belum ada perubahan stok",
  },
  emptyDescription: {
    id: "stock.history.emptyDescription",
    defaultMessage:
      "Tidak ada barang masuk, terjual, atau koreksi pada tanggal ini.",
  },
  notFound: {
    id: "stock.history.notFound",
    defaultMessage: "Perubahan stok tidak ditemukan",
  },
  noneFiltered: {
    id: "stock.history.noneFiltered",
    defaultMessage: "Tidak ada perubahan stok dengan filter ini.",
  },
});

type HistoryPageProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
  filters: HistoryFilters;
  onOutletChange: (outletId: string | undefined) => void;
  /** Takes only what changes. */
  onFilterChange: (changes: HistoryFilters) => void;
};

/** What changed the stock of an outlet, when, and who did it. */
export function HistoryPage({
  session,
  outletId,
  filters,
  onOutletChange,
  onFilterChange,
}: HistoryPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const { outletList, outlets, outlet, isForeign } = useStockOutlet(
    session,
    outletId,
  );
  const { itemId, type } = filters;
  const view = outlet && toView(outlet, filters);
  const movements = useInfiniteQuery({
    ...movementsQuery(outlet?.id ?? "", {
      itemId,
      type,
      businessDateFrom: view?.range.from,
      businessDateTo: view?.range.to,
    }),
    enabled: outlet !== undefined,
  });
  const levels = useQuery({
    ...allLevelsQuery(outlet?.id ?? ""),
    enabled: outlet !== undefined,
    select: toLevelsByItem,
  });
  const names = useStaffNames(session);
  const failed = [outletList, movements].find(hasFailed);
  const { titleRef, retry } = useRetry([failed ?? movements]);

  // With their units, or without them when those do not come.
  const rows = isLoading(levels)
    ? undefined
    : movements.data?.pages.flatMap(({ result }) => result);
  // No change with the filter of before says nothing about the one of now.
  const isWaiting = !rows || (rows.length === 0 && movements.isPlaceholderData);
  const known =
    itemId === undefined
      ? undefined
      : (levels.data?.get(itemId) ??
        rows?.find((movement) => movement.itemId === itemId));
  // Another outlet can have neither a level nor a change of the item.
  const [lastKnown, setLastKnown] = useState(known);
  if (known && known !== lastKnown) setLastKnown(known);
  const itemName =
    lastKnown?.itemId === itemId ? lastKnown?.itemName : undefined;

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
        actions={
          <StockActions
            session={session}
            outletId={outletId}
            outlet={outlet}
            hasButtons={!isForeign && outlets?.length !== 0}
            returnFocusTo={titleRef}
          />
        }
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
        <HistoryToolbar
          session={session}
          view={view}
          item={
            itemId === undefined
              ? null
              : { id: itemId, name: itemName ?? "", secondary: "" }
          }
          type={type}
          onFilterChange={onFilterChange}
        />
        <HistoryTable
          aria-labelledby={titleId}
          movements={isWaiting ? undefined : rows}
          levels={levels.data}
          timeZone={outlet?.timeZone}
          canViewCosts={session.permissions.includes("costs.view")}
          names={names}
          isBusy={isWaiting || movements.isPlaceholderData}
        >
          {itemId || type ? (
            <NoResults
              title={intl.formatMessage(messages.notFound)}
              description={intl.formatMessage(messages.noneFiltered)}
              onClear={() => {
                onFilterChange({ itemId: undefined, type: undefined });
                titleRef.current?.focus({ preventScroll: true });
              }}
            />
          ) : (
            <EmptyState
              icon={ClockCounterClockwiseIcon}
              title={intl.formatMessage(messages.empty)}
              headingLevel={2}
              description={intl.formatMessage(messages.emptyDescription)}
            />
          )}
        </HistoryTable>
        {!isWaiting && rows.length > 0 && (
          <LoadMore
            hasMore={movements.hasNextPage}
            isLoading={movements.isFetchingNextPage}
            hasFailed={movements.isFetchNextPageError}
            onLoadMore={() => void movements.fetchNextPage()}
          />
        )}
      </>
    );
  }
}

const toLevelsByItem = ({ rows }: List<StockLevel>) =>
  new Map(rows.map((level) => [level.itemId, level]));

/** The last seven days of the outlet, unless the address has dates that can be. */
function toView(outlet: Outlet, { from, to }: HistoryFilters) {
  const today = businessDateAt(new Date(), outlet);
  const isPossible =
    from !== undefined && to !== undefined && from <= to && to <= today;
  return {
    outletId: outlet.id,
    today,
    range: isPossible ? { from, to } : { from: addDays(today, -6), to: today },
  };
}
