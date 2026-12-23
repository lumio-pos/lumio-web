import { StorefrontIcon } from "@phosphor-icons/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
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
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { legalEntitiesQuery } from "./outlet-queries.ts";
import styles from "./outlets-page.module.css";
import { OutletsTable } from "./outlets-table.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "outlets.page.documentTitle",
    defaultMessage: "Outlet · Lumio",
  },
  title: { id: "outlets.page.title", defaultMessage: "Outlet" },
  ownBusiness: {
    id: "outlets.page.ownBusiness",
    defaultMessage:
      "Tempat usahamu berjualan. Tiap outlet punya zona waktu dan jam pergantian harinya sendiri.",
  },
  ownOutlets: {
    id: "outlets.page.ownOutlets",
    defaultMessage: "Outlet tempat kamu bekerja.",
  },
  legalEntity: {
    id: "outlets.page.legalEntity",
    defaultMessage: "Badan usaha",
  },
  allLegalEntities: {
    id: "outlets.page.allLegalEntities",
    defaultMessage: "Semua badan usaha",
  },
  status: { id: "outlets.page.status", defaultMessage: "Status" },
  allStatuses: {
    id: "outlets.page.allStatuses",
    defaultMessage: "Semua status",
  },
  active: { id: "outlets.page.active", defaultMessage: "Aktif" },
  archived: { id: "outlets.page.archived", defaultMessage: "Diarsipkan" },
  failed: {
    id: "outlets.page.failed",
    defaultMessage: "Daftar outlet belum bisa dibuka",
  },
  notFoundTitle: {
    id: "outlets.page.notFoundTitle",
    defaultMessage: "Outlet tidak ditemukan",
  },
  notFound: {
    id: "outlets.page.notFound",
    defaultMessage: "Tidak ada outlet dengan filter ini.",
  },
  noneTitle: {
    id: "outlets.page.noneTitle",
    defaultMessage: "Belum ada outlet",
  },
  askOwner: {
    id: "outlets.page.askOwner",
    defaultMessage: "Minta pemilik usaha menambahkanmu ke outlet.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "outlets.page.count",
  defaultMessage: "{count, number} outlet",
});

type Filters = {
  status?: "active" | "archived";
  legalEntityId?: string;
};

type OutletsPageProps = {
  session: Session;
  /** Of the address. */
  filters: Filters;
  onFilterChange: (changes: Filters) => void;
};

const all = "all";

export function OutletsPage({
  session,
  filters,
  onFilterChange,
}: OutletsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const canManage = session.permissions.includes("outlets.manage");
  const outletList = useQuery({
    ...outletsQuery(session),
    // Another key belongs to each set of outlets that the person works in.
    placeholderData: keepPreviousData,
  });
  const legalEntities = useQuery(legalEntitiesQuery);
  const { titleRef, retry } = useRetry([outletList]);
  const focusTitle = () => titleRef.current?.focus({ preventScroll: true });

  // Only those who see the filter can take it off again.
  const legalEntityId = canManage ? filters.legalEntityId : undefined;
  const legalEntity = legalEntities.data?.find(
    ({ id }) => id === legalEntityId,
  );
  // Until then nobody can tell whether the id in the address is a choice.
  const isChoiceKnown =
    legalEntityId === undefined || !isLoading(legalEntities);
  const outlets = isChoiceKnown ? outletList.data : undefined;
  const rows = outlets?.filter(
    (outlet) =>
      (!filters.status || outlet.isActive === (filters.status === "active")) &&
      (!legalEntity || outlet.legalEntityId === legalEntity.id),
  );

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={intl.formatMessage(
          canManage ? messages.ownBusiness : messages.ownOutlets,
        )}
      />
      <PendingStatus
        isPending={isLoading(outletList) || isLoading(legalEntities)}
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (hasFailed(outletList)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={outletList.error}
          isRetrying={outletList.isFetching}
          onRetry={() => {
            void retry();
            if (hasFailed(legalEntities)) void legalEntities.refetch();
          }}
        />
      );
    }
    const isEmpty = outlets?.length === 0;
    return (
      <>
        {!isEmpty && renderToolbar()}
        <OutletsTable
          aria-labelledby={titleId}
          outlets={rows}
          legalEntities={legalEntities}
        >
          {isEmpty ? (
            <EmptyState
              icon={StorefrontIcon}
              title={intl.formatMessage(messages.noneTitle)}
              headingLevel={2}
              description={intl.formatMessage(messages.askOwner)}
            />
          ) : (
            <NoResults
              title={intl.formatMessage(messages.notFoundTitle)}
              description={intl.formatMessage(messages.notFound)}
              onClear={() => {
                onFilterChange({ status: undefined, legalEntityId: undefined });
                focusTitle();
              }}
            />
          )}
        </OutletsTable>
      </>
    );
  }

  function renderToolbar() {
    // Most businesses have none, and the filter would hold one choice.
    const hasLegalEntities = legalEntities.data
      ? legalEntities.data.length > 0
      : outlets?.some((outlet) => outlet.legalEntityId !== null);
    return (
      <Toolbar
        end={rows && intl.formatMessage(countMessage, { count: rows.length })}
      >
        {canManage && hasLegalEntities && (
          <div className={styles.legalEntity}>
            <Select
              label={intl.formatMessage(messages.legalEntity)}
              value={legalEntity?.id ?? all}
              onChange={(id) =>
                onFilterChange({ legalEntityId: id === all ? undefined : id })
              }
              isDisabled={!legalEntities.data || !outlets}
              options={[
                {
                  id: all,
                  name: intl.formatMessage(messages.allLegalEntities),
                },
                ...(legalEntities.data ?? []),
              ]}
            />
          </div>
        )}
        <div className={styles.status}>
          <Select
            label={intl.formatMessage(messages.status)}
            value={filters.status ?? all}
            onChange={(id) =>
              onFilterChange({
                status: id === "active" || id === "archived" ? id : undefined,
              })
            }
            isDisabled={!outlets}
            options={[
              { id: all, name: intl.formatMessage(messages.allStatuses) },
              { id: "active", name: intl.formatMessage(messages.active) },
              { id: "archived", name: intl.formatMessage(messages.archived) },
            ]}
          />
        </div>
      </Toolbar>
    );
  }
}
