import { PlusIcon } from "@phosphor-icons/react";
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
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { Pagination } from "../../components/ui/pagination/pagination.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import emptyDevices from "./assets/empty-devices.svg";
import { stateNames } from "./device-badge.tsx";
import { DeviceDetails } from "./device-details.tsx";
import { type DeviceFilters, devicePageQuery } from "./device-queries.ts";
import styles from "./devices-page.module.css";
import { DevicesTable } from "./devices-table.tsx";
import { OutletsFailed } from "./outlets-failed.tsx";
import { useDeviceDialogs } from "./use-device-dialogs.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "devices.page.documentTitle",
    defaultMessage: "Perangkat · Lumio",
  },
  title: { id: "devices.page.title", defaultMessage: "Perangkat" },
  subtitle: {
    id: "devices.page.subtitle",
    defaultMessage:
      "Tablet dan komputer kasir yang terhubung ke outlet kamu. Staf masuk dengan PIN.",
  },
  status: { id: "devices.page.status", defaultMessage: "Status" },
  allStatuses: {
    id: "devices.page.allStatuses",
    defaultMessage: "Semua status",
  },
  noun: { id: "devices.page.noun", defaultMessage: "perangkat" },
  failed: {
    id: "devices.page.failed",
    defaultMessage: "Daftar perangkat belum bisa dibuka",
  },
  notFoundTitle: {
    id: "devices.page.notFoundTitle",
    defaultMessage: "Perangkat tidak ditemukan",
  },
  notFound: {
    id: "devices.page.notFound",
    defaultMessage: "Tidak ada perangkat dengan filter ini.",
  },
  noOutletTitle: {
    id: "devices.page.noOutletTitle",
    defaultMessage: "Buat outlet dulu",
  },
  noOutlet: {
    id: "devices.page.noOutlet",
    defaultMessage: "Tiap perangkat kasir terhubung ke satu outlet.",
  },
  openOutlets: {
    id: "devices.page.openOutlets",
    defaultMessage: "Buka Outlet",
  },
  firstTitle: {
    id: "devices.page.firstTitle",
    defaultMessage: "Hubungkan perangkat kasir pertamamu",
  },
  first: {
    id: "devices.page.first",
    defaultMessage:
      "Buat kode di sini, lalu ketik kodenya di Lumio pada tablet atau komputer kasir. Satu perangkat untuk satu outlet.",
  },
  noneTitle: {
    id: "devices.page.noneTitle",
    defaultMessage: "Belum ada perangkat",
  },
  none: {
    id: "devices.page.none",
    defaultMessage: "Perangkat kasir yang terhubung muncul di sini.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "devices.page.count",
  defaultMessage: "{count, number} perangkat",
});

const states = ["active", "locked", "revoked"] as const;

type DevicesPageProps = {
  session: Session;
  /** Of the address, like the page. */
  filters: DeviceFilters;
  onFilterChange: (changes: DeviceFilters) => void;
  /** From 1 on. */
  page: number;
  onPageChange: (page: number) => void;
  /** The device whose details are open. */
  deviceId: string | undefined;
  onDetailsClose: () => void;
};

export function DevicesPage({
  session,
  filters: { status, ...filters },
  onFilterChange,
  page,
  onPageChange,
  deviceId,
  onDetailsClose,
}: DevicesPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const outlets = useQuery(outletsQuery(session));
  const activeOutlets = outlets.data?.filter(({ isActive }) => isActive);
  const hasOutletSelect =
    (activeOutlets?.length ?? session.outletIds.length) > 1;
  // Only a filter that the select shows can be taken off again. It offers no
  // archived outlet.
  const isChoice =
    hasOutletSelect &&
    (activeOutlets?.some(({ id }) => id === filters.outletId) ?? true);
  const isForeign =
    filters.outletId !== undefined &&
    !session.outletIds.includes(filters.outletId);
  const outletId = isChoice ? filters.outletId : undefined;

  const list = useQuery({
    ...devicePageQuery(session, { outletId, status }, page),
    enabled: !isForeign,
  });
  const failed = [list, outlets].filter(hasFailed);
  const { titleRef, retry } = useRetry(failed);
  const { connectNew, toActions, dialog } = useDeviceDialogs({
    session,
    outlets: outlets.data,
    outletId,
    returnFocusTo: titleRef,
  });

  // The session can be older than what the person may see now.
  const isRefused =
    isForeign || (list.data === null && !list.isPlaceholderData);
  const devices = list.data?.result ?? [];
  const total = list.data?.meta.total ?? 0;
  // No row at all, and not only on this page or with the filter of before.
  const isEmpty = list.isSuccess && !list.isPlaceholderData && total === 0;
  const isWaiting = isLoading(outlets) || (devices.length === 0 && !isEmpty);
  const hasList = !isRefused && !hasFailed(list);

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={<FormattedMessage {...messages.subtitle} />}
        actions={renderConnectButton("primary")}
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
            value={status ?? "all"}
            onChange={(id) =>
              onFilterChange({ status: states.find((state) => state === id) })
            }
            options={[
              { id: "all", name: intl.formatMessage(messages.allStatuses) },
              ...states.map((state) => ({
                id: state,
                name: intl.formatMessage(stateNames[state]),
              })),
            ]}
          />
        </div>
      </Toolbar>
      {renderList()}
      {deviceId !== undefined && (
        <DeviceDetails
          key={deviceId}
          deviceId={deviceId}
          row={devices.find(({ id }) => id === deviceId)}
          session={session}
          onClose={onDetailsClose}
          returnFocusTo={titleRef}
        />
      )}
      {dialog}
    </Page>
  );

  function renderConnectButton(variant: "primary" | "secondary") {
    return (
      connectNew && (
        <Button
          variant={variant}
          icon={<PlusIcon />}
          isDisabled={isLoading(outlets)}
          unavailableReason={connectNew.unavailableReason}
          onPress={connectNew.onAction}
        >
          {connectNew.label}
        </Button>
      )
    );
  }

  function renderList() {
    if (isRefused) {
      return <NoOutletAccess hasOtherOutlets={hasOutletSelect} />;
    }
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
          <OutletsFailed isRetrying={isRetrying} onRetry={onRetry} />
        )}
        <DevicesTable
          aria-labelledby={titleId}
          devices={isWaiting ? undefined : devices}
          isBusy={isWaiting || list.isPlaceholderData}
          outlets={outlets.data}
          toActions={toActions}
        >
          {renderEmpty()}
        </DevicesTable>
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

  function renderEmpty() {
    if (activeOutlets?.length === 0) {
      return (
        <EmptyState
          illustration={emptyDevices}
          title={intl.formatMessage(messages.noOutletTitle)}
          headingLevel={2}
          description={<FormattedMessage {...messages.noOutlet} />}
          action={
            session.permissions.includes("outlets.manage") && (
              <ButtonLink to="/outlets" variant="secondary">
                <FormattedMessage {...messages.openOutlets} />
              </ButtonLink>
            )
          }
        />
      );
    }
    if (outletId !== undefined || status !== undefined) {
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
    return connectNew ? (
      <EmptyState
        illustration={emptyDevices}
        title={intl.formatMessage(messages.firstTitle)}
        headingLevel={2}
        description={<FormattedMessage {...messages.first} />}
        action={renderConnectButton("secondary")}
      />
    ) : (
      <EmptyState
        illustration={emptyDevices}
        title={intl.formatMessage(messages.noneTitle)}
        headingLevel={2}
        description={<FormattedMessage {...messages.none} />}
      />
    );
  }
}
