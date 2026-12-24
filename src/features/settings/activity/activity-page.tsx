import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { PartlyFailed } from "../../../components/layout/partly-failed.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { EmptyState } from "../../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../../components/ui/empty-state/no-results.tsx";
import { LoadMore } from "../../../components/ui/load-more/load-more.tsx";
import type {
  Permission,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { dateAt } from "../../../lib/business-date.ts";
import { devicesQuery } from "../../../lib/devices.ts";
import { formatDates, zoneOfOutlets } from "../../../lib/format.ts";
import { outletsQuery } from "../../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../../lib/query-state.ts";
import { allStaffQuery } from "../../../lib/staff.ts";
import { SettingsPage } from "../settings-page.tsx";
import { ActivityTable } from "./activity-table.tsx";
import { ActivityToolbar } from "./activity-toolbar.tsx";
import styles from "./activity.module.css";
import { dataGroups } from "./entry-actions.ts";
import { EntryDetails, MissingEntry } from "./entry-details.tsx";
import {
  dataIn,
  type LogFilters,
  logQuery,
  rangeIn,
  toParams,
} from "./log-query.ts";

const messages = defineMessages({
  title: { id: "settings.activity.title", defaultMessage: "Riwayat aktivitas" },
  description: {
    id: "settings.activity.description",
    defaultMessage:
      "Siapa mengubah apa di semua outlet, dari yang terbaru. Catatan ini tidak bisa diubah atau dihapus.",
  },
  failed: {
    id: "settings.activity.failed",
    defaultMessage: "Riwayat belum bisa dibuka",
  },
  namesFailed: {
    id: "settings.activity.namesFailed",
    defaultMessage: "Sebagian nama belum bisa dimuat.",
  },
  empty: {
    id: "settings.activity.empty",
    defaultMessage: "Belum ada aktivitas",
  },
  emptyDescription: {
    id: "settings.activity.emptyDescription",
    defaultMessage: "Setiap perubahan data akan tercatat di sini.",
  },
  notFound: {
    id: "settings.activity.notFound",
    defaultMessage: "Tidak ada aktivitas yang cocok",
  },
  noneFiltered: {
    id: "settings.activity.noneFiltered",
    defaultMessage:
      "Tidak ada catatan dengan filter ini. Coba filter lain atau hapus filter.",
  },
});
const noneInDatesMessage = defineMessage<{ data: string; dates: string }>({
  id: "settings.activity.noneInDates",
  defaultMessage:
    "Tidak ada catatan tentang {data} pada {dates}. Coba tanggal lain atau hapus filter.",
});

type ActivityPageProps = {
  session: Session;
  /** Of the address. */
  filters: LogFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: LogFilters) => void;
  /** Takes all the others off. */
  onFilterReplace: (filters: LogFilters) => void;
  /** The entry of the address, which stands open beside the list. */
  eventId: string | undefined;
  onDetailsClose: () => void;
};

/** Who changed what in the business, when, and from where. */
export function ActivityPage({
  session,
  filters,
  onFilterChange,
  onFilterReplace,
  eventId,
  onDetailsClose,
}: ActivityPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const can = (permission: Permission) =>
    session.permissions.includes(permission);

  // The names of the entries come from these lists. Read each time the page
  // opens, or somebody who is new would be missing in them.
  const outlets = useQuery({
    ...outletsQuery(session),
    staleTime: 0,
    enabled: can("outlets.view"),
  });
  const staff = useQuery({
    ...allStaffQuery(session),
    staleTime: 0,
    enabled: can("staff.view"),
  });
  const devices = useQuery({
    ...devicesQuery(session),
    staleTime: 0,
    enabled: can("devices.view"),
  });
  const failedNames = [outlets, staff, devices].filter(hasFailed);

  const now = new Date();
  const zone =
    can("outlets.view") && isLoading(outlets)
      ? undefined
      : zoneOfOutlets(
          intl,
          now.toISOString(),
          outlets.data?.filter(({ isActive }) => isActive) ?? [],
        );
  const log = useInfiniteQuery({
    ...logQuery(toParams(filters, zone?.timeZone ?? "")),
    // The dates are days in that zone.
    enabled: zone !== undefined || rangeIn(filters) === undefined,
  });
  const failed = [...(hasFailed(log) ? [log] : []), ...failedNames];
  const { titleRef, retry } = useRetry(failed);
  const isRetrying = failed.some(({ isFetching }) => isFetching);

  const entries = zone && log.data?.pages.flatMap(({ result }) => result);
  // No entry with the filters of before says nothing about those of now.
  const isWaiting = !entries || (entries.length === 0 && log.isPlaceholderData);
  const opened = entries?.find(({ id }) => id === eventId);
  // New entries push the older ones out of the part that is loaded.
  const [lastOpened, setLastOpened] = useState(opened);
  if (opened && opened !== lastOpened) setLastOpened(opened);
  const entry = lastOpened?.id === eventId ? lastOpened : undefined;

  const { from, to, ...others } = filters;
  const hasFilter =
    rangeIn(filters) !== undefined ||
    Object.values(others).some((value) => value !== undefined);
  const clear = () => {
    onFilterReplace({});
    titleRef.current?.focus({ preventScroll: true });
  };

  return (
    <SettingsPage session={session} part="activity">
      <div className={styles.head}>
        <h2
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={`lumio-text-title-m ${styles.title}`}
        >
          <FormattedMessage {...messages.title} />
        </h2>
        <p className={`lumio-text-body-m ${styles.description}`}>
          <FormattedMessage {...messages.description} />
        </p>
      </div>
      <ActivityToolbar
        session={session}
        filters={filters}
        onFilterChange={onFilterChange}
        onClear={hasFilter ? clear : undefined}
        today={zone && dateAt(now, zone.timeZone)}
      />
      {renderLog()}
    </SettingsPage>
  );

  function renderLog() {
    const onRetry = () => void retry();
    if (hasFailed(log)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={log.error}
          isRetrying={isRetrying}
          onRetry={onRetry}
        />
      );
    }
    return (
      <>
        <PendingStatus isPending={isWaiting} />
        {failedNames.length > 0 && (
          <PartlyFailed isRetrying={isRetrying} onRetry={onRetry}>
            <FormattedMessage {...messages.namesFailed} />
          </PartlyFailed>
        )}
        <ActivityTable
          aria-labelledby={titleId}
          session={session}
          entries={isWaiting ? undefined : entries}
          isBusy={isWaiting || log.isPlaceholderData}
          zone={zone}
        >
          {hasFilter ? (
            <NoResults
              title={intl.formatMessage(messages.notFound)}
              description={describeNone(intl, filters)}
              onClear={clear}
            />
          ) : (
            <EmptyState
              icon={ClockCounterClockwiseIcon}
              title={intl.formatMessage(messages.empty)}
              description={intl.formatMessage(messages.emptyDescription)}
            />
          )}
        </ActivityTable>
        {!isWaiting && entries.length > 0 && (
          <LoadMore
            hasMore={log.hasNextPage}
            isLoading={log.isFetchingNextPage}
            hasFailed={log.isFetchNextPageError}
            onLoadMore={() => void log.fetchNextPage()}
          />
        )}
        {renderDetails()}
      </>
    );
  }

  function renderDetails() {
    if (eventId === undefined || !zone) return null;
    const layerProps = { onClose: onDetailsClose, returnFocusTo: titleRef };
    if (entry) {
      return (
        <EntryDetails
          key={entry.id}
          {...layerProps}
          entry={entry}
          session={session}
          zone={zone}
          onHistoryOpen={onFilterReplace}
        />
      );
    }
    const hasAnswer = log.isSuccess && !log.isPlaceholderData;
    return hasAnswer && <MissingEntry {...layerProps} />;
  }
}

function describeNone(intl: IntlShape, filters: LogFilters): string {
  const { staffId, deviceId, action, entityId } = filters;
  const data = dataIn(filters);
  const range = rangeIn(filters);
  return data && range && !staffId && !deviceId && !action && !entityId
    ? intl.formatMessage(noneInDatesMessage, {
        data: intl.formatMessage(dataGroups[data].name).toLowerCase(),
        dates: formatDates(intl, range.from, range.to),
      })
    : intl.formatMessage(messages.noneFiltered);
}
