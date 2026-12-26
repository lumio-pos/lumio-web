import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import nothingAsked from "../../../assets/status-profile-locked.svg";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { StateCard } from "../../../components/layout/state-card.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import {
  Pagination,
  pageSize,
} from "../../../components/ui/pagination/pagination.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { getGetSessionQueryKey } from "../../../lib/api/generated/endpoints.ts";
import type {
  Session,
  SupportAccessRequest,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../../lib/api/invalidate.ts";
import { zoneOfOutlets } from "../../../lib/format.ts";
import { outletsQuery } from "../../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../../lib/query-state.ts";
import { SettingsPage } from "../settings-page.tsx";
import { AccessDetails } from "./access-details.tsx";
import { HistoryTable } from "./history-table.tsx";
import { RequestCard } from "./request-card.tsx";
import { requestsQuery } from "./request-queries.ts";
import { isOver } from "./request-texts.ts";
import { RunningCard } from "./running-card.tsx";
import { SupportAccessClosed } from "./support-access-closed.tsx";
import styles from "./support-access.module.css";

const messages = defineMessages({
  title: { id: "settings.support.title", defaultMessage: "Akses tim Lumio" },
  description: {
    id: "settings.support.description",
    defaultMessage:
      "Tim Lumio hanya bisa melihat penjualanmu kalau kamu izinkan.",
  },
  history: { id: "settings.support.history", defaultMessage: "Riwayat akses" },
  noun: { id: "settings.support.noun", defaultMessage: "akses" },
  failed: {
    id: "settings.support.failed",
    defaultMessage: "Akses tim Lumio belum bisa dibuka",
  },
  tooLateTitle: {
    id: "settings.support.tooLateTitle",
    defaultMessage: "Permintaan ini sudah tidak bisa dijawab",
  },
  tooLate: {
    id: "settings.support.tooLate",
    defaultMessage:
      "Sudah dijawab orang lain, lewat 7 hari, atau dibatalkan Lumio.",
  },
  emptyTitle: {
    id: "settings.support.emptyTitle",
    defaultMessage: "Belum pernah ada permintaan",
  },
  empty: {
    id: "settings.support.empty",
    defaultMessage:
      "Kalau kamu butuh bantuan dan tim Lumio perlu melihat penjualanmu, permintaannya muncul di sini.",
  },
});

type SupportAccessPageProps = {
  session: Session;
  /** Of the history. */
  page: number;
  onPageChange: (page: number) => void;
  /** The request of the address, which stands open beside the list. */
  requestId: string | undefined;
  onDetailsClose: () => void;
};

/** Who of Lumio support may read the sales, and what they did with it. */
export function SupportAccessPage({
  session,
  page,
  onPageChange,
  requestId,
  onDetailsClose,
}: SupportAccessPageProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const historyId = useId();
  const [isTooLate, setIsTooLate] = useState(false);
  const requests = useQuery(requestsQuery);
  const canViewOutlets = session.permissions.includes("outlets.view");
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: canViewOutlets,
  });
  const { titleRef, retry } = useRetry([requests]);
  const zone =
    canViewOutlets && isLoading(outlets)
      ? undefined
      : zoneOfOutlets(
          intl,
          new Date().toISOString(),
          outlets.data?.filter(({ isActive }) => isActive) ?? [],
        );

  const isRefused = requests.data === null;
  useEffect(() => {
    if (!isRefused) return;
    // The person no longer works in all outlets. The menu follows the session.
    const [address] = getGetSessionQueryKey();
    void invalidateReads(queryClient, address);
  }, [isRefused, queryClient]);

  const opened = requests.data?.find(({ id }) => id === requestId);
  // Nothing can be opened before the answer.
  const isUnknown =
    requestId !== undefined &&
    requests.isSuccess &&
    !requests.isFetching &&
    (!opened || opened.state === "waiting");
  const takeOffUnknown = useEffectEvent(onDetailsClose);
  useEffect(() => {
    if (isUnknown) takeOffUnknown();
  }, [isUnknown]);

  if (isRefused) return <SupportAccessClosed session={session} />;
  return (
    <SettingsPage session={session} part="support">
      <div className={styles.head}>
        <h2
          ref={titleRef}
          tabIndex={-1}
          className={`lumio-text-title-m ${styles.title}`}
        >
          <FormattedMessage {...messages.title} />
        </h2>
        <p className={`lumio-text-body-m ${styles.description}`}>
          <FormattedMessage {...messages.description} />
        </p>
      </div>
      {isTooLate && (
        <StatusBanner
          tone="neutral"
          title={intl.formatMessage(messages.tooLateTitle)}
        >
          <FormattedMessage {...messages.tooLate} />
        </StatusBanner>
      )}
      {renderRequests()}
    </SettingsPage>
  );

  function renderRequests() {
    if (hasFailed(requests)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={requests.error}
          isRetrying={requests.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    const all = requests.data;
    if (!all || !zone) {
      return (
        <>
          <PendingStatus isPending />
          {renderHistory(undefined)}
        </>
      );
    }
    if (all.length === 0) {
      return (
        <StateCard
          illustration={nothingAsked}
          title={intl.formatMessage(messages.emptyTitle)}
          headingLevel={2}
        >
          <FormattedMessage {...messages.empty} />
        </StateCard>
      );
    }
    // The button that was pressed goes away with its card.
    const focusTitle = () => titleRef.current?.focus({ preventScroll: true });
    const cardProps = {
      session,
      zone,
      onStart: () => setIsTooLate(false),
      onDone: focusTitle,
      onTooLate: () => {
        setIsTooLate(true);
        focusTitle();
      },
    };
    const waiting = all.filter(({ state }) => state === "waiting");
    const running = all.filter(({ state }) => state === "running");
    const over = all.filter(isOver);
    return (
      <>
        {waiting.map((request) => (
          <RequestCard key={request.id} request={request} {...cardProps} />
        ))}
        {running.map((request) => (
          <RunningCard key={request.id} request={request} {...cardProps} />
        ))}
        {over.length > 0 && renderHistory(over)}
        {opened && opened.state !== "waiting" && (
          <AccessDetails
            key={opened.id}
            request={opened}
            zone={zone}
            onClose={onDetailsClose}
            returnFocusTo={titleRef}
          />
        )}
      </>
    );
  }

  function renderHistory(over: SupportAccessRequest[] | undefined) {
    return (
      <section aria-labelledby={historyId} className={styles.history}>
        <h2 id={historyId} className={`lumio-text-title-m ${styles.title}`}>
          <FormattedMessage {...messages.history} />
        </h2>
        <HistoryTable
          aria-labelledby={historyId}
          requests={over?.slice((page - 1) * pageSize, page * pageSize)}
          zone={zone}
        />
        {over && (
          <Pagination
            page={page}
            total={over.length}
            noun={intl.formatMessage(messages.noun)}
            onChange={onPageChange}
          />
        )}
      </section>
    );
  }
}
