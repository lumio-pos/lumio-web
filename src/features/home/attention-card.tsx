import { CheckCircleIcon } from "@phosphor-icons/react";
import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type {
  Permission,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import styles from "./attention-card.module.css";
import { AttentionItem } from "./attention-item.tsx";
import {
  closedShiftsQuery,
  findAttention,
  stockAlertsQuery,
} from "./attention.ts";
import { useDevices } from "./devices.ts";
import type { HomeOutlet } from "./outlets.ts";
import { useUndatedQuery } from "./use-undated-query.ts";

const messages = defineMessages({
  title: { id: "home.attention.title", defaultMessage: "Perlu dicek" },
  nothing: {
    id: "home.attention.nothing",
    defaultMessage: "Tidak ada yang perlu dicek",
  },
  failed: {
    id: "home.attention.failed",
    defaultMessage: "Daftar ini belum bisa dibuka",
  },
  partlyFailed: {
    id: "home.attention.partlyFailed",
    defaultMessage: "Sebagian belum bisa dimuat.",
  },
  retry: { id: "home.attention.retry", defaultMessage: "Coba lagi" },
});

type AttentionCardProps = {
  /** Those in view, at least one. Undefined while they load. */
  outlets: HomeOutlet[] | undefined;
  serverLead: number;
  session: Session;
};

export function AttentionCard({
  outlets,
  serverLead,
  session,
}: AttentionCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const may = (permission: Permission) =>
    session.permissions.includes(permission);
  const alerts = useUndatedQuery({
    ...stockAlertsQuery(session),
    enabled: may("stock.view"),
  });
  const devices = useDevices(session, serverLead);
  const shifts = useUndatedQuery({
    ...closedShiftsQuery(session, outlets),
    enabled: may("shifts.view"),
  });
  const sources = [alerts, devices, shifts].filter(({ canView }) => canView);
  const failed = sources.filter(hasFailed);
  const { titleRef, retry } = useRetry(failed);

  if (sources.length === 0) return null;

  const isWaiting = !outlets || sources.some(isLoading);
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={isWaiting}
      className={styles.card}
    >
      <h2
        ref={titleRef}
        id={titleId}
        tabIndex={-1}
        className={`lumio-text-title-m ${styles.title}`}
      >
        <FormattedMessage {...messages.title} />
      </h2>
      {isWaiting ? <SkeletonItems /> : renderFindings(outlets)}
    </section>
  );

  function renderFindings(inView: HomeOutlet[]) {
    const isRetrying = failed.some(({ isFetching }) => isFetching);
    const onRetry = () => void retry();
    if (failed.length === sources.length) {
      return (
        <div className={styles.state}>
          <LoadFailed
            title={intl.formatMessage(messages.failed)}
            isRetrying={isRetrying}
            onRetry={onRetry}
          />
        </div>
      );
    }

    const findings = findAttention(
      { alerts: alerts.data, devices: devices.data, shifts: shifts.data },
      inView,
      devices.readAt,
    );
    const found = findings.filter(({ rows }) => rows.length > 0);
    // Nothing in the part of a list that was read does not mean nothing at all.
    const isPartial =
      failed.length > 0 ||
      findings.some(({ rows, isComplete }) => !isComplete && rows.length === 0);
    if (found.length === 0 && !isPartial) {
      return (
        <div className={styles.state}>
          <EmptyState
            icon={CheckCircleIcon}
            title={intl.formatMessage(messages.nothing)}
          />
        </div>
      );
    }
    return (
      <>
        {found.length > 0 && (
          <ul className={styles.list}>
            {found.map((finding) => (
              <AttentionItem
                key={finding.kind}
                finding={finding}
                outlets={inView}
                now={devices.readAt}
                canViewDays={may("day-close-reports.view")}
              />
            ))}
          </ul>
        )}
        {isPartial && (
          <div role="status" className={styles.partlyFailed}>
            <span className="lumio-text-body-m">
              <FormattedMessage {...messages.partlyFailed} />
            </span>
            {failed.length > 0 && (
              <Button
                variant="ghost"
                size="small"
                isPending={isRetrying}
                onPress={onRetry}
              >
                <FormattedMessage {...messages.retry} />
              </Button>
            )}
          </div>
        )}
      </>
    );
  }
}

function SkeletonItems() {
  return (
    <div className={styles.list}>
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className={styles.skeletonItem}>
          <span className={styles.skeletonIcon} />
          <div className={styles.skeletonText}>
            <SkeletonBar width={180} />
            <SkeletonBar width={120} />
          </div>
        </div>
      ))}
    </div>
  );
}
