import { PlusIcon, StorefrontIcon } from "@phosphor-icons/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import type { MenuAction } from "../../components/ui/menu/row-menu.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import { readOnlyReason, useWorksInAllOutlets } from "../../lib/access.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { AddOutlet } from "./add-outlet.tsx";
import { ArchiveOutlet } from "./archive-outlet.tsx";
import { EditOutlet } from "./edit-outlet.tsx";
import { LegalEntities } from "./legal-entities.tsx";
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
  addFirst: {
    id: "outlets.page.addFirst",
    defaultMessage: "Tambah outlet pertamamu supaya kasir bisa mulai jualan.",
  },
  askOwner: {
    id: "outlets.page.askOwner",
    defaultMessage: "Minta pemilik usaha menambahkanmu ke outlet.",
  },
  add: { id: "outlets.page.add", defaultMessage: "Tambah outlet" },
  edit: { id: "outlets.page.edit", defaultMessage: "Ubah" },
  archive: { id: "outlets.page.archive", defaultMessage: "Arsipkan" },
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

/** What stands above the list. */
type Layer =
  | { kind: "add" }
  | { kind: "legal-entities" }
  // The outlet stays as it was when the form opened, whatever the list reads.
  | { kind: "edit" | "archive"; outlet: Outlet };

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
  const [layer, setLayer] = useState<Layer>();
  const closeLayer = () => setLayer(undefined);
  const locked = readOnlyReason(intl, session);
  // An invoice counts the outlets in use. Without any, a business that stopped
  // could never pay, so the API lets it add one.
  const hasNoneInUse = outletList.data?.every(({ isActive }) => !isActive);
  const addLocked = hasNoneInUse ? undefined : locked;
  const worksInAll = useWorksInAllOutlets(session);
  const canAdd = canManage && worksInAll !== false;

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
        actions={
          canManage && (
            <div className={styles.actions}>
              <Button
                variant="secondary"
                onPress={() => setLayer({ kind: "legal-entities" })}
              >
                <FormattedMessage {...messages.legalEntity} />
              </Button>
              {canAdd && (
                <Button
                  icon={<PlusIcon />}
                  unavailableReason={addLocked}
                  onPress={() => setLayer({ kind: "add" })}
                >
                  <FormattedMessage {...messages.add} />
                </Button>
              )}
            </div>
          )
        }
      />
      <PendingStatus
        isPending={isLoading(outletList) || isLoading(legalEntities)}
      />
      {renderContent()}
      {renderLayer()}
    </Page>
  );

  // Not tied to the rights of now: a form that is open stays, with all that is
  // typed in it, when the role loses the right.
  function renderLayer() {
    if (!layer) return null;
    if (layer.kind === "add") {
      return (
        <AddOutlet
          session={session}
          onAdded={() => {
            closeLayer();
            // They could hide the new outlet.
            if (filters.status || filters.legalEntityId) clearFilters();
          }}
          onClose={closeLayer}
          returnFocusTo={titleRef}
        />
      );
    }
    if (layer.kind === "legal-entities") {
      return (
        <LegalEntities
          session={session}
          // The API gives everybody the own outlets only.
          outlets={worksInAll ? outletList.data : undefined}
          onClose={closeLayer}
          returnFocusTo={titleRef}
        />
      );
    }
    if (layer.kind === "archive") {
      return (
        <ArchiveOutlet
          session={session}
          outlet={layer.outlet}
          onArchived={closeLayer}
          onClose={closeLayer}
          returnFocusTo={titleRef}
        />
      );
    }
    return (
      <EditOutlet
        session={session}
        outlet={layer.outlet}
        onClose={closeLayer}
        returnFocusTo={titleRef}
      />
    );
  }

  function clearFilters() {
    onFilterChange({ status: undefined, legalEntityId: undefined });
  }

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
          toActions={canManage ? toActions : undefined}
        >
          {isEmpty ? (
            renderEmpty()
          ) : (
            <NoResults
              title={intl.formatMessage(messages.notFoundTitle)}
              description={intl.formatMessage(messages.notFound)}
              onClear={() => {
                clearFilters();
                focusTitle();
              }}
            />
          )}
        </OutletsTable>
      </>
    );
  }

  function toActions(outlet: Outlet): MenuAction[] {
    return [
      {
        id: "edit",
        label: intl.formatMessage(messages.edit),
        unavailableReason: locked,
        onAction: () => setLayer({ kind: "edit", outlet }),
      },
      {
        id: "archive",
        label: intl.formatMessage(messages.archive),
        unavailableReason: locked,
        onAction: () => setLayer({ kind: "archive", outlet }),
      },
    ];
  }

  function renderEmpty() {
    return (
      <EmptyState
        icon={StorefrontIcon}
        title={intl.formatMessage(messages.noneTitle)}
        headingLevel={2}
        description={intl.formatMessage(
          canAdd ? messages.addFirst : messages.askOwner,
        )}
        action={
          canAdd && (
            <Button
              variant="secondary"
              unavailableReason={addLocked}
              onPress={() => setLayer({ kind: "add" })}
            >
              <FormattedMessage {...messages.add} />
            </Button>
          )
        }
      />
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
