import type { IntlShape } from "react-intl";
import { formatTime } from "../../../lib/format.ts";

/** "19 Des" */
export function formatShortDate(
  intl: IntlShape,
  instant: string,
  timeZone: string,
): string {
  return intl.formatDate(instant, { timeZone, day: "numeric", month: "short" });
}

/** "19 Des 21.40", by the clock of the outlet. */
export function formatMoment(
  intl: IntlShape,
  instant: string,
  timeZone: string,
): string {
  const date = formatShortDate(intl, instant, timeZone);
  return `${date} ${formatTime(intl, instant, { timeZone })}`;
}

/**
 * The date of a time that does not lie on its business date, such as one after
 * midnight. Undefined when the business date says it.
 */
export function otherDate(
  intl: IntlShape,
  instant: string,
  timeZone: string,
  businessDate: string,
): string | undefined {
  const date = formatShortDate(intl, instant, timeZone);
  // A date without a time is read as midnight UTC.
  const expected = formatShortDate(intl, businessDate, "UTC");
  return date === expected ? undefined : date;
}
