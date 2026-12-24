import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { Page } from "../../components/layout/page.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import type { MenuAction } from "../../components/ui/menu/row-menu.tsx";
import { Pagination } from "../../components/ui/pagination/pagination.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Outlet,
  Session,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { addDays, businessDateAt } from "../../lib/business-date.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import emptyProducts from "./assets/empty-products.svg";
import { NoOutlet } from "./no-outlet.tsx";
import { StockActions } from "./stock-actions.tsx";
import { StockCorrection } from "./stock-correction.tsx";
import { StockHeader } from "./stock-header.tsx";
import {
  ingredientsQuery,
  type LevelFilters,
  levelsQuery,
} from "./stock-queries.ts";
import { StockTable } from "./stock-table.tsx";
import { StockThreshold } from "./stock-threshold.tsx";
import { StockTiles } from "./stock-tiles.tsx";
import { StockToolbar } from "./stock-toolbar.tsx";
import { StockWaste, wasteMessage } from "./stock-waste.tsx";
import { useStockOutlet } from "./use-stock-outlet.ts";

const messages = defineMessages({
  documentTitle: {
    id: "stock.page.documentTitle",
    defaultMessage: "Stok · Lumio",
  },
  firstGoodsIn: {
    id: "stock.page.firstGoodsIn",
    defaultMessage: "Catat barang masuk",
  },
  threshold: {
    id: "stock.page.threshold",
    defaultMessage: "Ubah batas menipis",
  },
  correction: {
    id: "stock.page.correction",
    defaultMessage: "Koreksi stok",
  },
  history: { id: "stock.page.history", defaultMessage: "Lihat riwayat" },
  noun: { id: "stock.page.noun", defaultMessage: "item" },
  failed: {
    id: "stock.page.failed",
    defaultMessage: "Daftar stok belum bisa dibuka",
  },
  empty: {
    id: "stock.page.empty",
    defaultMessage: "Belum ada stok tercatat",
  },
  emptyDescription: {
    id: "stock.page.emptyDescription",
    defaultMessage:
      "Produk dan bahan dengan Lacak stok muncul di sini setelah barang masuk pertama atau stok awal dicatat.",
  },
  notFound: {
    id: "stock.page.notFound",
    defaultMessage: "Item tidak ditemukan",
  },
  noneFiltered: {
    id: "stock.page.noneFiltered",
    defaultMessage: "Tidak ada item dengan filter ini.",
  },
});

type StockPageProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
  filters: LevelFilters;
  onOutletChange: (outletId: string | undefined) => void;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: LevelFilters) => void;
};

/**
 * What is open above the list. The item and the outlet stay as they were when
 * it opened, so that a change of the address never sends it somewhere else.
 */
type Layer = {
  part: typeof StockThreshold | typeof StockCorrection | typeof StockWaste;
  level: StockLevel;
  outlet: Outlet;
};

export function StockPage({
  session,
  outletId,
  filters,
  onOutletChange,
  onFilterChange,
}: StockPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const can = (permission: Session["permissions"][number]) =>
    session.permissions.includes(permission);
  const canViewCosts = can("costs.view");
  const canManage = can("stock.manage");
  const locked = readOnlyReason(intl, session);
  const { outletList, outlets, outlet, isForeign } = useStockOutlet(
    session,
    outletId,
  );
  const levels = useQuery({
    ...levelsQuery(outlet?.id ?? "", filters),
    enabled: outlet !== undefined,
  });
  const ingredients = useQuery({
    ...ingredientsQuery,
    enabled: outlet !== undefined && can("catalogue.view"),
  });
  const failed = hasFailed(outletList) ? outletList : levels;
  const { titleRef, retry } = useRetry([failed]);
  const [layer, setLayer] = useState<Layer>();

  const { search, status, page = 1 } = filters;
  const total = levels.data?.meta.total ?? 0;
  // No rows can also be the answer to the filters of before, or a page after
  // the last one, which the pager leaves by itself.
  const isOutdated = levels.isPlaceholderData || total > 0;
  const answered = levels.data?.result;
  const rows = answered?.length === 0 && isOutdated ? undefined : answered;
  const isEmpty = rows?.length === 0 && !search && !status;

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
            // From the start, so that nothing moves when the rest comes.
            hasButtons={!isForeign && outlets?.length !== 0 && !isEmpty}
            returnFocusTo={titleRef}
          />
        }
      />
      {renderContent()}
      {layer && (
        <layer.part
          session={session}
          level={layer.level}
          outlet={layer.outlet}
          onClose={() => setLayer(undefined)}
          returnFocusTo={titleRef}
        />
      )}
    </Page>
  );

  function renderContent() {
    if (isForeign) {
      return <NoOutletAccess hasOtherOutlets={(outlets?.length ?? 0) > 1} />;
    }
    if (hasFailed(failed)) {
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
        <PendingStatus isPending={!rows} />
        {!isEmpty && (
          <>
            <StockTiles outletId={outlet?.id} canViewCosts={canViewCosts} />
            <StockToolbar
              filters={filters}
              onFilterChange={onFilterChange}
              total={rows && total}
            />
          </>
        )}
        <StockTable
          aria-labelledby={titleId}
          levels={rows}
          ingredients={ingredients.data}
          canViewCosts={canViewCosts}
          isBusy={!rows || levels.isPlaceholderData}
          toActions={toActions}
        >
          {isEmpty ? (
            <EmptyState
              illustration={emptyProducts}
              title={intl.formatMessage(messages.empty)}
              headingLevel={2}
              description={intl.formatMessage(messages.emptyDescription)}
              action={
                canManage && (
                  <ButtonLink
                    to="/stock/goods-in"
                    search={{ outletId: outlet?.id }}
                    icon={<PlusIcon />}
                    unavailableReason={locked}
                  >
                    <FormattedMessage {...messages.firstGoodsIn} />
                  </ButtonLink>
                )
              }
            />
          ) : (
            <NoResults
              title={intl.formatMessage(messages.notFound)}
              description={intl.formatMessage(messages.noneFiltered)}
              onClear={() => {
                onFilterChange({ search: undefined, status: undefined });
                titleRef.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </StockTable>
        {/* Without a total every page but the first would be past the end. */}
        {levels.data && (
          <Pagination
            page={page}
            total={total}
            noun={intl.formatMessage(messages.noun)}
            onChange={(next) => onFilterChange({ page: next })}
          />
        )}
      </>
    );
  }

  function toActions(level: StockLevel): MenuAction[] {
    if (!outlet) return [];
    const { itemId } = level;
    const today = businessDateAt(new Date(), outlet);
    const history: MenuAction = {
      id: "history",
      label: intl.formatMessage(messages.history),
      link: {
        to: "/stock/history",
        search: {
          outletId: outlet.id,
          itemId,
          from: addDays(today, -29),
          to: today,
        },
      },
    };
    // The API refuses every write on what is not tracked.
    const isUntracked = ingredients.data?.byId.get(itemId)?.isStocked === false;
    if (!canManage || isUntracked) return [history];
    const open = (part: Layer["part"]) => ({
      unavailableReason: locked,
      onAction: () => setLayer({ part, level, outlet }),
    });
    return [
      {
        id: "threshold",
        label: intl.formatMessage(messages.threshold),
        ...open(StockThreshold),
      },
      {
        id: "correction",
        label: intl.formatMessage(messages.correction),
        ...open(StockCorrection),
      },
      {
        id: "waste",
        label: intl.formatMessage(wasteMessage),
        ...open(StockWaste),
      },
      history,
    ];
  }
}
