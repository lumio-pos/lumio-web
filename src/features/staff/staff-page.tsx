import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { Pagination } from "../../components/ui/pagination/pagination.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import emptyStaff from "./assets/empty-staff.svg";
import styles from "./staff-page.module.css";
import {
  type StaffFilters,
  staffPageQuery,
  useStaffNames,
} from "./staff-queries.ts";
import { StaffTable } from "./staff-table.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "staff.page.documentTitle",
    defaultMessage: "Staf · Lumio",
  },
  title: { id: "staff.page.title", defaultMessage: "Staf" },
  wholeBusiness: {
    id: "staff.page.wholeBusiness",
    defaultMessage: "Atur siapa saja yang bisa masuk ke kasir dan back office.",
  },
  ownOutlets: {
    id: "staff.page.ownOutlets",
    defaultMessage: "Atur staf di outlet yang kamu kelola.",
  },
  status: { id: "staff.page.status", defaultMessage: "Status" },
  active: { id: "staff.page.active", defaultMessage: "Aktif" },
  inactive: { id: "staff.page.inactive", defaultMessage: "Nonaktif" },
  noun: { id: "staff.page.noun", defaultMessage: "staf" },
  failed: {
    id: "staff.page.failed",
    defaultMessage: "Daftar staf belum bisa dibuka",
  },
  partlyFailed: {
    id: "staff.page.partlyFailed",
    defaultMessage: "Sebagian belum bisa dimuat.",
  },
  retry: { id: "staff.page.retry", defaultMessage: "Coba lagi" },
  noInactiveTitle: {
    id: "staff.page.noInactiveTitle",
    defaultMessage: "Belum ada staf nonaktif",
  },
  noInactive: {
    id: "staff.page.noInactive",
    defaultMessage:
      "Staf yang dinonaktifkan muncul di sini. Riwayat penjualan mereka tetap tersimpan.",
  },
  notFoundTitle: {
    id: "staff.page.notFoundTitle",
    defaultMessage: "Staf tidak ditemukan",
  },
  notFound: {
    id: "staff.page.notFound",
    defaultMessage: "Tidak ada staf dengan filter ini.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "staff.page.count",
  defaultMessage: "{count, number} staf",
});

type StaffPageProps = {
  session: Session;
  /** Of the address, like the page. */
  filters: StaffFilters;
  onFilterChange: (changes: StaffFilters) => void;
  /** From 1 on. */
  page: number;
  onPageChange: (page: number) => void;
};

export function StaffPage({
  session,
  filters: { status, ...filters },
  onFilterChange,
  page,
  onPageChange,
}: StaffPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const worksInAllOutlets = useWorksInAllOutlets(session);
  const { names, areLoading, failed: failedNames } = useStaffNames(session);

  const activeOutlets = names.outlets?.filter(({ isActive }) => isActive);
  const hasOutletSelect =
    session.permissions.includes("outlets.view") &&
    (activeOutlets?.length ?? session.outletIds.length) > 1;
  const isForeign =
    filters.outletId !== undefined &&
    !session.outletIds.includes(filters.outletId);
  // Only a filter that the select shows can be taken off again. It offers no
  // archived outlet.
  const isChoice =
    hasOutletSelect &&
    (activeOutlets?.some(({ id }) => id === filters.outletId) ?? true);
  const outletId = isChoice ? filters.outletId : undefined;

  const list = useQuery({
    ...staffPageQuery(session, { outletId, status }, page),
    enabled: !isForeign,
  });
  const failed = [...(hasFailed(list) ? [list] : []), ...failedNames];
  const { titleRef, retry } = useRetry(failed);

  const people = list.data?.result ?? [];
  const total = list.data?.meta.total ?? 0;
  // No row at all, and not only on this page or with the filter of before.
  const isEmpty = list.isSuccess && !list.isPlaceholderData && total === 0;
  const isWaiting = areLoading || (people.length === 0 && !isEmpty);
  const hasList = !isForeign && !hasFailed(list);

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={
          worksInAllOutlets === undefined
            ? // Keeps the height of the line until somebody can tell.
              "\u00a0"
            : intl.formatMessage(
                worksInAllOutlets
                  ? messages.wholeBusiness
                  : messages.ownOutlets,
              )
        }
      />
      <PendingStatus isPending={hasList && isWaiting} />
      <Toolbar
        end={
          hasList && !isWaiting
            ? intl.formatMessage(countMessage, { count: total })
            : undefined
        }
      >
        {hasOutletSelect && (
          <div className={styles.outletSelect}>
            <OutletSelect
              outlets={activeOutlets}
              outletId={isForeign ? filters.outletId : outletId}
              onChange={(id) => onFilterChange({ outletId: id })}
            />
          </div>
        )}
        <div className={styles.statusSelect}>
          <Select
            label={intl.formatMessage(messages.status)}
            value={status ?? "active"}
            onChange={(id) =>
              onFilterChange({ status: id === "inactive" ? id : undefined })
            }
            options={[
              { id: "active", name: intl.formatMessage(messages.active) },
              { id: "inactive", name: intl.formatMessage(messages.inactive) },
            ]}
          />
        </div>
      </Toolbar>
      {renderList()}
    </Page>
  );

  function renderList() {
    if (isForeign) return <NoOutletAccess hasOtherOutlets={hasOutletSelect} />;
    const isRetrying = failed.some(({ isFetching }) => isFetching);
    const onRetry = () => void retry();
    if (hasFailed(list)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={list.error}
          isRetrying={isRetrying}
          onRetry={onRetry}
        />
      );
    }
    return (
      <>
        {failed.length > 0 && (
          <div role="status" className={styles.partlyFailed}>
            <span className="lumio-text-body-m">
              <FormattedMessage {...messages.partlyFailed} />
            </span>
            <Button
              variant="ghost"
              size="small"
              isPending={isRetrying}
              onPress={onRetry}
            >
              <FormattedMessage {...messages.retry} />
            </Button>
          </div>
        )}
        <StaffTable
          aria-labelledby={titleId}
          people={isWaiting ? undefined : people}
          isBusy={isWaiting || list.isPlaceholderData}
          names={names}
          session={session}
        >
          {renderEmpty()}
        </StaffTable>
        <Pagination
          page={page}
          total={total}
          noun={intl.formatMessage(messages.noun)}
          onChange={onPageChange}
        />
      </>
    );
  }

  function renderEmpty() {
    if (status === "inactive" && outletId === undefined) {
      return (
        <EmptyState
          illustration={emptyStaff}
          title={intl.formatMessage(messages.noInactiveTitle)}
          headingLevel={2}
          description={<FormattedMessage {...messages.noInactive} />}
        />
      );
    }
    return (
      <NoResults
        title={intl.formatMessage(messages.notFoundTitle)}
        description={intl.formatMessage(messages.notFound)}
        onClear={() => {
          onFilterChange({ outletId: undefined, status: undefined });
          titleRef.current?.focus({ preventScroll: true });
        }}
      />
    );
  }
}
