import type { IntlShape } from "react-intl";

/** U+2212, for reading only. The API and files take "-". */
export const minusSign = "−";

// Not the currency style of Intl: Safari 27 leaves out the blank after "Rp".
function withRp(amount: number, digits: string): string {
  return `${amount < 0 ? minusSign : ""}Rp\u00a0${digits}`;
}

/**
 * "Rp 4.865.000", and "−Rp 54.000" below zero. With `hasSign` it is
 * "+Rp 5.000", for what comes on top of a price.
 */
export function formatRupiah(
  intl: IntlShape,
  amount: number,
  { hasSign = false }: { hasSign?: boolean } = {},
): string {
  const plus = hasSign && amount > 0 ? "+" : "";
  return `${plus}${withRp(amount, intl.formatNumber(Math.abs(amount)))}`;
}

/** "Rp 4,87 jt", for a place that has no room for the whole amount. */
export function formatCompactRupiah(intl: IntlShape, amount: number): string {
  return withRp(
    amount,
    intl.formatNumber(Math.abs(amount), {
      notation: "compact",
      maximumFractionDigits: 2,
    }),
  );
}

// A business date is a text such as "2026-12-20" and not an instant. It is read
// as midnight UTC, so it has to be written in that zone too: in the zone of a
// browser further west it would be the day before.
const businessDate = { timeZone: "UTC" } as const;

const dayMonthYear = {
  day: "numeric",
  month: "short",
  year: "numeric",
} as const;

/** "18 Des 2026" */
export function formatDate(intl: IntlShape, date: string): string {
  return intl.formatDate(date, { ...businessDate, ...dayMonthYear });
}

/** "14–20 Des 2026", or one date when both ends are the same. */
export function formatDates(intl: IntlShape, from: string, to: string): string {
  return intl.formatDateTimeRange(from, to, {
    ...businessDate,
    ...dayMonthYear,
  });
}

/** "Minggu, 20 Des 2026", or both ends when they differ. */
export function formatDateRange(
  intl: IntlShape,
  from: string,
  to: string,
): string {
  return intl.formatDateTimeRange(from, to, {
    ...businessDate,
    ...dayMonthYear,
    weekday: "long",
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

/** "Sab, 19 Des", or "Sab, 19 Des 2026" with the year. */
export function formatWeekdayDate(
  intl: IntlShape,
  date: string,
  { hasYear = false }: { hasYear?: boolean } = {},
): string {
  return intl.formatDate(date, {
    ...businessDate,
    ...dayMonthYear,
    weekday: "short",
    year: hasYear ? "numeric" : undefined,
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

type Zone = {
  timeZone: string;
  /** Adds WIB, WITA or WIT. */
  hasZoneLabel?: boolean;
  /** "14.32.05", for a log. */
  hasSeconds?: boolean;
};

/** For a time that belongs to no outlet. */
export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** "18 Des 2026, 14.32", or "18 Des 2026, 14.32 WIB" with the label. */
export function formatDateTime(
  intl: IntlShape,
  instant: string,
  zone: Zone,
): string {
  const { timeZone } = zone;
  const date = intl.formatDate(instant, { timeZone, ...dayMonthYear });
  // In one format, the engine decides what stands between the two.
  return `${date}, ${formatTime(intl, instant, zone)}`;
}

/** "20 Des, 14.32", with the year when it is not the one of today. */
export function formatShortDateTime(
  intl: IntlShape,
  instant: string,
  zone: Zone,
): string {
  const { timeZone } = zone;
  const yearOf = (time: string | number) =>
    intl.formatDate(time, { timeZone, year: "numeric" });
  const isThisYear = yearOf(instant) === yearOf(Date.now());
  const date = intl.formatDate(instant, {
    timeZone,
    ...dayMonthYear,
    year: isThisYear ? undefined : "numeric",
  });
  return `${date}, ${formatTime(intl, instant, zone)}`;
}

/** "14.32", or "14.32 WIB" with the label. */
export function formatTime(
  intl: IntlShape,
  instant: string,
  { timeZone, hasZoneLabel = false, hasSeconds = false }: Zone,
): string {
  return intl.formatTime(instant, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: hasSeconds ? "2-digit" : undefined,
    timeZoneName: hasZoneLabel ? "short" : undefined,
  });
}

/**
 * The time where the outlets are, or here when they are in several zones. It
 * names its zone when an outlet has another time than the browser.
 */
export function formatOutletTime(
  intl: IntlShape,
  instant: string,
  outlets: { timeZone: string }[],
): string {
  return formatTime(intl, instant, zoneOfOutlets(intl, instant, outlets));
}

/** The same for other formats, as the zone that they take. */
export function zoneOfOutlets(
  intl: IntlShape,
  instant: string,
  outlets: { timeZone: string }[],
) {
  const here = browserZone();
  const zones = [...new Set(outlets.map(({ timeZone }) => timeZone))];
  const timeIn = (timeZone: string) => formatTime(intl, instant, { timeZone });
  return {
    timeZone: zones.length === 1 ? zones[0] : here,
    hasZoneLabel: zones.some((zone) => timeIn(zone) !== timeIn(here)),
  };
}
