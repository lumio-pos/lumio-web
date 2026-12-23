import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import emptyDiscounts from "./assets/empty-discounts.svg";
import styles from "./discounts-page.module.css";
import { discountsQuery } from "./discounts-query.ts";
import { DiscountsTable } from "./discounts-table.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "discounts.page.documentTitle",
    defaultMessage: "Diskon · Lumio",
  },
  title: { id: "discounts.page.title", defaultMessage: "Diskon" },
  subtitle: {
    id: "discounts.page.subtitle",
    defaultMessage:
      "Diskon yang bisa dipilih kasir saat jualan. Berlaku di semua outlet.",
  },
  kind: { id: "discounts.page.kind", defaultMessage: "Jenis" },
  allKinds: { id: "discounts.page.allKinds", defaultMessage: "Semua jenis" },
  percent: { id: "discounts.page.percent", defaultMessage: "Persen" },
  amount: { id: "discounts.page.amount", defaultMessage: "Potongan harga" },
  status: { id: "discounts.page.status", defaultMessage: "Status" },
  allStatuses: {
    id: "discounts.page.allStatuses",
    defaultMessage: "Semua status",
  },
  active: { id: "discounts.page.active", defaultMessage: "Aktif" },
  inactive: { id: "discounts.page.inactive", defaultMessage: "Nonaktif" },
  failed: {
    id: "discounts.page.failed",
    defaultMessage: "Daftar diskon belum bisa dibuka",
  },
  notFoundTitle: {
    id: "discounts.page.notFoundTitle",
    defaultMessage: "Diskon tidak ditemukan",
  },
  notFound: {
    id: "discounts.page.notFound",
    defaultMessage: "Tidak ada diskon dengan filter ini.",
  },
  noneTitle: {
    id: "discounts.page.noneTitle",
    defaultMessage: "Belum ada diskon",
  },
  noneYet: {
    id: "discounts.page.noneYet",
    defaultMessage: "Diskon yang bisa dipilih kasir tampil di sini.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "discounts.page.count",
  defaultMessage: "{count, number} diskon",
});

type Filters = {
  kind?: "percent" | "amount";
  status?: "active" | "inactive";
};

type DiscountsPageProps = {
  /** Of the address. */
  filters: Filters;
  onFilterChange: (changes: Filters) => void;
};

const all = "all";

export function DiscountsPage({ filters, onFilterChange }: DiscountsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const discountList = useQuery(discountsQuery);
  const { titleRef, retry } = useRetry([discountList]);
  const discounts = discountList.data;
  const rows = discounts?.filter(
    ({ kind, isActive }) =>
      (!filters.kind || kind === filters.kind) &&
      (!filters.status || isActive === (filters.status === "active")),
  );

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={intl.formatMessage(messages.subtitle)}
      />
      <PendingStatus isPending={isLoading(discountList)} />
      {renderContent()}
    </Page>
  );

  function clearFilters() {
    onFilterChange({ kind: undefined, status: undefined });
  }

  function renderContent() {
    if (hasFailed(discountList)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={discountList.error}
          isRetrying={discountList.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    return (
      <>
        {renderToolbar()}
        <DiscountsTable aria-labelledby={titleId} discounts={rows}>
          {discounts?.length === 0 ? (
            <EmptyState
              illustration={emptyDiscounts}
              title={intl.formatMessage(messages.noneTitle)}
              headingLevel={2}
              description={intl.formatMessage(messages.noneYet)}
            />
          ) : (
            <NoResults
              title={intl.formatMessage(messages.notFoundTitle)}
              description={intl.formatMessage(messages.notFound)}
              onClear={() => {
                clearFilters();
                // The button that was pressed goes away.
                titleRef.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </DiscountsTable>
      </>
    );
  }

  function renderToolbar() {
    return (
      <Toolbar
        end={rows && intl.formatMessage(countMessage, { count: rows.length })}
      >
        <div className={styles.kind}>
          <Select
            label={intl.formatMessage(messages.kind)}
            value={filters.kind ?? all}
            onChange={(id) =>
              onFilterChange({
                kind: id === "percent" || id === "amount" ? id : undefined,
              })
            }
            isDisabled={!discounts}
            options={[
              { id: all, name: intl.formatMessage(messages.allKinds) },
              { id: "percent", name: intl.formatMessage(messages.percent) },
              { id: "amount", name: intl.formatMessage(messages.amount) },
            ]}
          />
        </div>
        <div className={styles.status}>
          <Select
            label={intl.formatMessage(messages.status)}
            value={filters.status ?? all}
            onChange={(id) =>
              onFilterChange({
                status: id === "active" || id === "inactive" ? id : undefined,
              })
            }
            isDisabled={!discounts}
            options={[
              { id: all, name: intl.formatMessage(messages.allStatuses) },
              { id: "active", name: intl.formatMessage(messages.active) },
              { id: "inactive", name: intl.formatMessage(messages.inactive) },
            ]}
          />
        </div>
      </Toolbar>
    );
  }
}
