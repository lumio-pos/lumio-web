import { useQuery } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from "react-intl";
import { BackLink } from "../../../components/layout/back-link.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type {
  DayCloseReport,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatTime, formatWeekdayDate } from "../../../lib/format.ts";
import { hasFailed, useRetry } from "../../../lib/query-state.ts";
import { salesSummaryQuery } from "../sales-summary.ts";
import styles from "./cards.module.css";
import { CashCard } from "./cash-card.tsx";
import { DayFrame } from "./day-frame.tsx";
import { type DayAddress, useDay } from "./day-query.ts";
import { DayReceivedCard } from "./day-received-card.tsx";
import { LeftOutCard } from "./left-out-card.tsx";
import { formatMoment, formatShortDate } from "./moments.ts";
import { NotFinalBanner } from "./not-final-banner.tsx";
import { ShiftsCard } from "./shifts-card.tsx";
import { TabletsCard } from "./tablets-card.tsx";
import { TenderTotalsCard } from "./tender-totals-card.tsx";

const messages = defineMessages({
  days: { id: "reports.day.days", defaultMessage: "Tutup hari" },
  notCounted: {
    id: "reports.day.notCounted",
    defaultMessage:
      "Dihitung dan selisih muncul setelah semua shift hari ini ditutup.",
  },
  countMissing: {
    id: "reports.day.countMissing",
    defaultMessage:
      "Ada shift yang ditutup tanpa hitungan kas, jadi selisihnya tidak diketahui.",
  },
});
const subtitleMessage = defineMessage<{
  outlet: string;
  start: string;
  end: string;
}>({
  id: "reports.day.subtitle",
  defaultMessage: "{outlet} · hari bisnis {start} sampai {end}",
});
const nonCashMessage = defineMessage<{ count: number }>({
  id: "reports.day.nonCash",
  defaultMessage: "Lihat {count, number} pembayaran non-tunai",
});

type DayPageProps = { session: Session; address: DayAddress };

/** What one outlet took in on one business day, and what is still missing. */
export function DayPage({ session, address }: DayPageProps) {
  const intl = useIntl();
  const view = useDay(session, address);
  const { day, outlet } = view;
  const { outletId, businessDate } = address;
  const canSeeSales =
    !view.isForeign && session.permissions.includes("reports.view");
  const sales = useQuery(
    salesSummaryQuery(session, {
      params: canSeeSales
        ? {
            businessDateFrom: businessDate,
            businessDateTo: businessDate,
            outletId,
          }
        : undefined,
    }),
  );
  const { titleRef, retry } = useRetry(
    hasFailed(sales) ? [...view.failed, sales] : view.failed,
  );

  return (
    <DayFrame
      view={view}
      backLink={
        <BackLink to="/reports/day-close" search={{ outletId }}>
          {intl.formatMessage(messages.days)}
        </BackLink>
      }
      title={formatWeekdayDate(intl, businessDate, { hasYear: true })}
      titleRef={titleRef}
      subtitle={
        day && outlet ? (
          intl.formatMessage(subtitleMessage, {
            outlet: outlet.name,
            ...toBounds(intl, day),
          })
        ) : (
          <SkeletonBar width={320} />
        )
      }
      actions={
        day &&
        day.nonCashPaymentCount > 0 && (
          <ButtonLink
            variant="secondary"
            to="/reports/day-close/$outletId/$businessDate/non-cash"
            params={address}
          >
            {intl.formatMessage(nonCashMessage, {
              count: day.nonCashPaymentCount,
            })}
          </ButtonLink>
        )
      }
      onRetry={() => void retry()}
    >
      <PendingStatus isPending={!day || !outlet} />
      {day && <NotFinalBanner day={day} />}
      {day && <LeftOutCard day={day} />}
      <div className={styles.cards}>
        <div className={styles.stack}>
          <TenderTotalsCard totals={day?.tenderTotals} />
          {day && (
            <DayReceivedCard sales={sales} onRetry={() => void retry()} />
          )}
        </div>
        <CashCard cash={day?.cash} note={day && explainCount(intl, day)} />
        <ShiftsCard
          day={day}
          hasLinks={session.permissions.includes("shifts.view")}
        />
        <TabletsCard day={day} />
      </div>
    </DayFrame>
  );
}

/** The zone stands here once, for every time on the page. */
function toBounds(
  intl: IntlShape,
  { businessDayStartsAt, businessDayEndsAt, timeZone }: DayCloseReport,
) {
  const endDate = formatShortDate(intl, businessDayEndsAt, timeZone);
  const endTime = formatTime(intl, businessDayEndsAt, {
    timeZone,
    hasZoneLabel: true,
  });
  return {
    start: formatMoment(intl, businessDayStartsAt, timeZone),
    end: `${endDate} ${endTime}`,
  };
}

/** Why there is no count of the cash. */
function explainCount(
  intl: IntlShape,
  { shifts, cash }: DayCloseReport,
): string | undefined {
  if (cash.countedCash !== null) return undefined;
  // Closing the last shift does not bring it either.
  const isMissing = shifts.some(
    ({ status, countedCash }) => status === "closed" && countedCash === null,
  );
  return intl.formatMessage(
    isMissing ? messages.countMissing : messages.notCounted,
  );
}
