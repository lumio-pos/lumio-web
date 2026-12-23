import type { IntlShape } from "react-intl";
import type {
  Invoice,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";

const dayMs = 24 * 60 * 60 * 1000;

const dayMonthYear = {
  day: "numeric",
  month: "short",
  year: "numeric",
} as const;

// Lumio counts the days of a bill in Jakarta, whatever the zone of the browser
// and of the outlets.
const inJakarta = { ...dayMonthYear, timeZone: "Asia/Jakarta" } as const;

/** "17 Des 2026" */
export function formatBillDate(
  intl: IntlShape,
  instant: string | number,
): string {
  return intl.formatDate(instant, inJakarta);
}

/**
 * "31 Des 2026", the last day before an end. The API gives the first moment
 * that no longer counts, which can be midnight of the next day. The states that
 * show an end have one, and a missing one reads as not known.
 */
export function formatLastDay(intl: IntlShape, end: string | null): string {
  return end === null ? "–" : formatBillDate(intl, Date.parse(end) - 1);
}

/** "1–31 Jan 2027", from the first day of a period to its last. */
export function formatBillPeriod(
  intl: IntlShape,
  { periodStart, periodEnd }: Pick<Invoice, "periodStart" | "periodEnd">,
): string {
  return intl.formatDateTimeRange(
    periodStart,
    Date.parse(periodEnd) - 1,
    inJakarta,
  );
}

/**
 * "5 Jan 2027", when the next invoice comes: 14 days before the period that it
 * is for. Undefined from then on.
 */
export function formatNextInvoiceDate(
  intl: IntlShape,
  { trialEndsAt, currentPeriodEnd }: Subscription,
  now: number,
): string | undefined {
  const periodStart = Math.max(
    Date.parse(trialEndsAt),
    Date.parse(currentPeriodEnd ?? trialEndsAt),
  );
  const issuedAt = periodStart - 14 * dayMs;
  return now < issuedAt ? formatBillDate(intl, issuedAt) : undefined;
}

/**
 * How long a new outlet was open in a period that was paid already. Both ends
 * are midnight where the outlet is, and the invoice does not name that zone.
 * The one furthest east puts all three midnights of Indonesia on the right day.
 */
export function describeCoveredDays(
  intl: IntlShape,
  coveredFrom: string,
  coveredTo: string,
): { count: number; period: string } {
  const from = Date.parse(coveredFrom);
  const to = Date.parse(coveredTo);
  return {
    count: (to - from) / dayMs,
    period: intl.formatDateTimeRange(from, to - dayMs, {
      ...dayMonthYear,
      timeZone: "Asia/Jayapura",
    }),
  };
}
