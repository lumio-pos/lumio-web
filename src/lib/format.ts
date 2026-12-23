import type { IntlShape } from "react-intl";

const rupiah = {
  style: "currency",
  currency: "IDR",
  // Set by hand, because the default differs by source: ISO 4217 gives the
  // rupiah two decimals and CLDR none.
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
  // An amount just below zero is rounded to minus zero, which by default reads
  // "-Rp 0".
  signDisplay: "negative",
} as const;

/** "Rp 4.865.000", and "-Rp 54.000" below zero. */
export function formatRupiah(intl: IntlShape, amount: number): string {
  return intl.formatNumber(amount, rupiah);
}

/** "Rp 4,87 jt", for a place that has no room for the whole amount. */
export function formatCompactRupiah(intl: IntlShape, amount: number): string {
  return intl.formatNumber(amount, {
    ...rupiah,
    notation: "compact",
    maximumFractionDigits: 2,
  });
}

// A business date is a text such as "2026-12-20" and not an instant. It is read
// as midnight UTC, so it has to be written in that zone too: in the zone of a
// browser further west it would be the day before.
const businessDate = { timeZone: "UTC" } as const;

/** "Minggu, 20 Des 2026", or both ends when they differ. */
export function formatDateRange(
  intl: IntlShape,
  from: string,
  to: string,
): string {
  return intl.formatDateTimeRange(from, to, {
    ...businessDate,
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "Sabtu, 19 Des" */
export function formatDay(intl: IntlShape, date: string): string {
  return intl.formatDate(date, {
    ...businessDate,
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

/** "Sab 19" */
export function formatShortDay(intl: IntlShape, date: string): string {
  // In one format the two get a comma between them, which the design has not.
  const weekday = intl.formatDate(date, { ...businessDate, weekday: "short" });
  const day = intl.formatDate(date, { ...businessDate, day: "numeric" });
  return `${weekday} ${day}`;
}

/** "Sabtu" */
export function formatWeekday(intl: IntlShape, date: string): string {
  return intl.formatDate(date, { ...businessDate, weekday: "long" });
}

/** "14.32", or "14.32 WIB" with the label of the zone. */
export function formatTime(
  intl: IntlShape,
  instant: string,
  { timeZone, hasZoneLabel }: { timeZone: string; hasZoneLabel: boolean },
): string {
  return intl.formatTime(instant, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: hasZoneLabel ? "short" : undefined,
  });
}
