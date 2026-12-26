import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import emptySearch from "../../../assets/empty-search.svg";
import { BackLink } from "../../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../../components/layout/page-header.tsx";
import { Page } from "../../../components/layout/page.tsx";
import { StateCard } from "../../../components/layout/state-card.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { readOnlyReason } from "../../../lib/access.ts";
import { useGetDevice } from "../../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Shift,
  ShiftReport,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatOutletTime, formatWeekdayDate } from "../../../lib/format.ts";
import { hasFailed, useRetry } from "../../../lib/query-state.ts";
import styles from "./cards.module.css";
import { CashMovementsCard } from "./cash-movements-card.tsx";
import { CloseShiftDialog } from "./close-shift-dialog.tsx";
import { formatShortDate } from "./moments.ts";
import { ShiftReceivedCard } from "./received-card.tsx";
import { ShiftBanners } from "./shift-banners.tsx";
import { ShiftCashCard } from "./shift-cash-card.tsx";
import pageStyles from "./shift-page.module.css";
import { shiftQuery } from "./shift-query.ts";
import { ShiftSummaryCard } from "./shift-summary-card.tsx";
import { TenderTotalsCard } from "./tender-totals-card.tsx";

const messages = defineMessages({
  shift: { id: "reports.shift.shift", defaultMessage: "Shift" },
  days: { id: "reports.shift.days", defaultMessage: "Tutup hari" },
  reports: { id: "reports.shift.reports", defaultMessage: "Laporan" },
  closedOnTill: {
    id: "reports.shift.closedOnTill",
    defaultMessage: "ditutup di tablet",
  },
  closedHere: {
    id: "reports.shift.closedHere",
    defaultMessage: "ditutup dari back office",
  },
  close: { id: "reports.shift.close", defaultMessage: "Tutup shift dari sini" },
  failed: {
    id: "reports.shift.failed",
    defaultMessage: "Shift belum bisa dibuka",
  },
  notFoundTitle: {
    id: "reports.shift.notFound.title",
    defaultMessage: "Shift ini tidak ditemukan",
  },
  notFound: {
    id: "reports.shift.notFound",
    defaultMessage:
      "Tautannya mungkin salah, atau shift ini dari outlet yang tidak bisa kamu buka.",
  },
  toDays: {
    id: "reports.shift.notFound.toDays",
    defaultMessage: "Lihat tutup hari",
  },
});
const documentTitleMessage = defineMessage<{ page: string }>({
  id: "reports.shift.documentTitle",
  defaultMessage: "{page} · Lumio",
});
const ofPersonMessage = defineMessage<{ name: string }>({
  id: "reports.shift.ofPerson",
  defaultMessage: "Shift {name}",
});
const atTillMessage = defineMessage<{ till: string }>({
  id: "reports.shift.atTill",
  defaultMessage: "Shift di {till}",
});
const salesMessage = defineMessage<{ count: number }>({
  id: "reports.shift.sales",
  defaultMessage: "Lihat {count, number} transaksi",
});
const hoursMessage = defineMessage<{ from: string; to: string }>({
  id: "reports.shift.hours",
  defaultMessage: "{from} sampai {to}",
});
const openedMessage = defineMessage<{ time: string }>({
  id: "reports.shift.opened",
  defaultMessage: "dibuka {time}",
});
const syncedMessage = defineMessage<{ time: string }>({
  id: "reports.shift.synced",
  defaultMessage: "terakhir sinkron {time}",
});

type ShiftPageProps = { session: Session; shiftId: string };

/** The report of one shift, which the office can close when its till is lost. */
export function ShiftPage({ session, shiftId }: ShiftPageProps) {
  const intl = useIntl();
  const query = useQuery(shiftQuery(shiftId));
  const { titleRef, retry } = useRetry([query]);
  const [isClosing, setIsClosing] = useState(false);
  const report = query.data ?? undefined;
  const shift = report?.shift;
  const isOpen = shift?.status === "open";
  const till = useGetDevice(shift?.deviceId ?? "", {
    query: {
      enabled: isOpen && session.permissions.includes("devices.view"),
      staleTime: 60 * 1000,
    },
  });
  if (query.data === null) return <ShiftNotFoundPage session={session} />;

  const canClose = session.permissions.includes("shifts.force-close");
  const canSeeSales = session.permissions.includes("sales.view");
  const title = shift
    ? nameShift(intl, shift)
    : intl.formatMessage(messages.shift);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <ShiftBackLink session={session} shift={shift} />
      <PageHeader
        ref={titleRef}
        title={title}
        subtitle={
          report
            ? describe(intl, report, till.data?.result.lastSyncAt)
            : !hasFailed(query) && <SkeletonBar width={320} />
        }
        actions={
          <div className={pageStyles.actions}>
            {isOpen && canClose && (
              <Button
                variant="danger"
                unavailableReason={readOnlyReason(intl, session)}
                onPress={() => setIsClosing(true)}
              >
                <FormattedMessage {...messages.close} />
              </Button>
            )}
            {canSeeSales && report && report.salesCount > 0 && (
              <ButtonLink
                variant="secondary"
                to="/reports/transactions"
                search={{ shiftId }}
              >
                {intl.formatMessage(salesMessage, { count: report.salesCount })}
              </ButtonLink>
            )}
          </div>
        }
      />
      {hasFailed(query) ? (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={query.error}
          isRetrying={query.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        <>
          <PendingStatus isPending={!report} />
          {shift && <ShiftBanners shift={shift} canClose={canClose} />}
          <div className={styles.cards}>
            <div className={styles.stack}>
              <TenderTotalsCard totals={report?.tenderTotals} />
              {report && <ShiftReceivedCard report={report} />}
            </div>
            <ShiftCashCard report={report} />
            <CashMovementsCard report={report} />
            <ShiftSummaryCard report={report} />
          </div>
        </>
      )}
      {/* Not only while the shift is open: it can be closed on its till in the
          meantime, and what was typed must not go without a word. */}
      {isClosing && shift && (
        <CloseShiftDialog
          session={session}
          shift={shift}
          onClose={() => setIsClosing(false)}
          returnFocusTo={titleRef}
        />
      )}
    </Page>
  );
}

type ShiftBackLinkProps = {
  session: Session;
  /** Undefined while it loads, and when there is none. */
  shift?: Shift;
};

/** To the day of the shift, or to the reports that the role may see. */
function ShiftBackLink({ session, shift }: ShiftBackLinkProps) {
  const intl = useIntl();
  if (!session.permissions.includes("day-close-reports.view")) {
    return (
      <BackLink to="/reports">{intl.formatMessage(messages.reports)}</BackLink>
    );
  }
  if (!shift) {
    return (
      <BackLink to="/reports/day-close">
        {intl.formatMessage(messages.days)}
      </BackLink>
    );
  }
  const { outletId, businessDate } = shift;
  return (
    <BackLink
      to="/reports/day-close/$outletId/$businessDate"
      params={{ outletId, businessDate }}
    >
      {formatWeekdayDate(intl, businessDate, { hasYear: true })}
    </BackLink>
  );
}

function nameShift(intl: IntlShape, { openedBy, deviceName }: Shift): string {
  return openedBy.name === null
    ? intl.formatMessage(atTillMessage, { till: deviceName })
    : intl.formatMessage(ofPersonMessage, { name: openedBy.name });
}

/** Where the shift was, from when to when, and how it ended. */
function describe(
  intl: IntlShape,
  { shift, outletName, timeZone }: ShiftReport,
  lastSyncAt: string | null | undefined,
): string {
  const { deviceName, openedAt, closedAt, closeSource } = shift;
  const openedOn = formatShortDate(intl, openedAt, timeZone);
  const from = `${openedOn} ${formatClock(openedAt)}`;
  const parts = [deviceName, outletName];
  if (closedAt === null) {
    parts.push(intl.formatMessage(openedMessage, { time: from }));
    if (lastSyncAt) {
      const syncedOn = formatShortDate(intl, lastSyncAt, timeZone);
      const time = `${syncedOn} ${formatClock(lastSyncAt)}`;
      parts.push(intl.formatMessage(syncedMessage, { time }));
    }
  } else {
    const closedOn = formatShortDate(intl, closedAt, timeZone);
    const time = formatClock(closedAt);
    const to = closedOn === openedOn ? time : `${closedOn} ${time}`;
    parts.push(
      intl.formatMessage(hoursMessage, { from, to }),
      intl.formatMessage(
        closeSource === "back_office"
          ? messages.closedHere
          : messages.closedOnTill,
      ),
    );
  }
  return parts.join(" · ");

  /** With the zone, when the outlet has another time than the browser. */
  function formatClock(instant: string): string {
    return formatOutletTime(intl, instant, [{ timeZone }]);
  }
}

/** For an address without a shift behind it. */
export function ShiftNotFoundPage({ session }: { session: Session }) {
  const intl = useIntl();
  const title = intl.formatMessage(messages.notFoundTitle);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <ShiftBackLink session={session} />
      <StateCard
        illustration={emptySearch}
        title={title}
        action={
          session.permissions.includes("day-close-reports.view") && (
            <ButtonLink to="/reports/day-close">
              <FormattedMessage {...messages.toDays} />
            </ButtonLink>
          )
        }
      >
        <FormattedMessage {...messages.notFound} />
      </StateCard>
    </Page>
  );
}
