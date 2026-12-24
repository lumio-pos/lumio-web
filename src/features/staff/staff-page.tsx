import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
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
import { PartlyFailed } from "../../components/layout/partly-failed.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { Pagination } from "../../components/ui/pagination/pagination.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import { readOnlyReason, useWorksInAllOutlets } from "../../lib/access.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { ActionLayer } from "./action-layer.tsx";
import { AddStaff } from "./add-staff.tsx";
import emptyStaff from "./assets/empty-staff.svg";
import { EditStaff } from "./edit-staff.tsx";
import { OwnProfileBanner } from "./own-profile-banner.tsx";
import type { StartedAction } from "./profile-actions.ts";
import { StaffDetails } from "./staff-details.tsx";
import styles from "./staff-page.module.css";
import {
  type StaffFilters,
  staffPageQuery,
  useStaffLookups,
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
  add: { id: "staff.page.add", defaultMessage: "Tambah staf" },
  status: { id: "staff.page.status", defaultMessage: "Status" },
  active: { id: "staff.page.active", defaultMessage: "Aktif" },
  inactive: { id: "staff.page.inactive", defaultMessage: "Nonaktif" },
  noun: { id: "staff.page.noun", defaultMessage: "staf" },
  failed: {
    id: "staff.page.failed",
    defaultMessage: "Daftar staf belum bisa dibuka",
  },
  firstTitle: {
    id: "staff.page.firstTitle",
    defaultMessage: "Tambahkan staf pertamamu",
  },
  first: {
    id: "staff.page.first",
    defaultMessage:
      "Staf masuk ke kasir dengan nama dan PIN. Email hanya perlu kalau mereka juga membuka back office.",
  },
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
  /** The person whose details are open. */
  staffId: string | undefined;
  onDetailsClose: () => void;
};

/** What stands above the list, apart from the details in the address. */
type Started =
  | StartedAction
  | { id: "add" }
  /** The own profile, with a PIN after the name. */
  | { id: "complete"; profile: Staff };

export function StaffPage({
  session,
  filters: { status, ...filters },
  onFilterChange,
  page,
  onPageChange,
  staffId,
  onDetailsClose,
}: StaffPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const worksInAllOutlets = useWorksInAllOutlets(session);
  const {
    names,
    invitations,
    areLoading,
    failed: failedLookups,
  } = useStaffLookups(session);
  const canAdd = (
    ["staff.manage", "roles.view", "outlets.view"] as const
  ).every((permission) => session.permissions.includes(permission));
  const [started, setStarted] = useState<Started>();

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
  const failed = [...(hasFailed(list) ? [list] : []), ...failedLookups];
  const { titleRef, retry } = useRetry(failed);

  const people = list.data?.result ?? [];
  const total = list.data?.meta.total ?? 0;
  // No row at all, and not only on this page or with the filter of before.
  const isEmpty = list.isSuccess && !list.isPlaceholderData && total === 0;
  const isAlone =
    total === 1 &&
    !list.isPlaceholderData &&
    outletId === undefined &&
    people[0]?.id === session.staffId;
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
        actions={canAdd && renderAddButton("primary")}
      />
      <PendingStatus isPending={hasList && isWaiting} />
      <OwnProfileBanner
        session={session}
        names={names}
        onComplete={(profile) => setStarted({ id: "complete", profile })}
      />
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
      {staffId !== undefined && (
        <StaffDetails
          key={staffId}
          staffId={staffId}
          row={people.find(({ id }) => id === staffId)}
          session={session}
          onClose={onDetailsClose}
          returnFocusTo={titleRef}
        />
      )}
      {renderLayer()}
    </Page>
  );

  function renderLayer() {
    if (!started) return null;
    const onClose = () => setStarted(undefined);
    const layerProps = { session, onClose, returnFocusTo: titleRef };
    const offerPin = (profile: Staff) => setStarted({ id: "pin", profile });
    if (started.id === "add") {
      return (
        <AddStaff
          {...layerProps}
          outletId={outletId}
          onAdded={(profile) => {
            // They could hide the new person.
            clearFilters();
            offerPin(profile);
          }}
        />
      );
    }
    if (started.id === "complete") {
      return (
        <EditStaff
          {...layerProps}
          profile={started.profile}
          onSaved={(profile) =>
            profile.isPinSet ? onClose() : offerPin(profile)
          }
        />
      );
    }
    return (
      <ActionLayer {...layerProps} started={started} outlets={names.outlets} />
    );
  }

  function clearFilters() {
    onFilterChange({ outletId: undefined, status: undefined });
  }

  function renderAddButton(variant: "primary" | "secondary") {
    return (
      <Button
        variant={variant}
        icon={<PlusIcon />}
        // The form offers all of them by name.
        isDisabled={!names.roles || !names.outlets}
        unavailableReason={readOnlyReason(intl, session)}
        onPress={() => setStarted({ id: "add" })}
      >
        <FormattedMessage {...messages.add} />
      </Button>
    );
  }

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
          <PartlyFailed isRetrying={isRetrying} onRetry={onRetry} />
        )}
        <StaffTable
          aria-labelledby={titleId}
          people={isWaiting ? undefined : people}
          isBusy={isWaiting || list.isPlaceholderData}
          names={names}
          invitations={invitations}
          session={session}
          onStart={setStarted}
        >
          {!isWaiting && renderMessage()}
        </StaffTable>
        {/* Without a total every page but the first would be past the end. */}
        {list.data && (
          <Pagination
            page={page}
            total={total}
            noun={intl.formatMessage(messages.noun)}
            onChange={onPageChange}
          />
        )}
      </>
    );
  }

  function renderMessage() {
    if (isAlone && canAdd) {
      return (
        <EmptyState
          illustration={emptyStaff}
          title={intl.formatMessage(messages.firstTitle)}
          headingLevel={2}
          description={<FormattedMessage {...messages.first} />}
          action={renderAddButton("secondary")}
        />
      );
    }
    if (people.length > 0) return undefined;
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
          clearFilters();
          titleRef.current?.focus({ preventScroll: true });
        }}
      />
    );
  }
}
