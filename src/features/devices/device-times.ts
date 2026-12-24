import { defineMessages, type IntlShape } from "react-intl";
import type {
  Device,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatShortDateTime, formatTime } from "../../lib/format.ts";
import { useCountdown } from "../../lib/use-countdown.ts";

const messages = defineMessages({
  now: { id: "devices.times.now", defaultMessage: "Baru saja" },
  never: { id: "devices.times.never", defaultMessage: "Belum pernah" },
});
const messagesWithCount = defineMessages<
  Record<"minutes" | "hours" | "silent", { count: number }>
>({
  minutes: {
    id: "devices.times.minutes",
    defaultMessage: "{count, number} menit lalu",
  },
  hours: {
    id: "devices.times.hours",
    defaultMessage: "{count, number} jam lalu",
  },
  silent: {
    id: "devices.times.silent",
    defaultMessage: "Tidak tersambung {count, number} hari",
  },
});

const minute = 60_000;
const day = 24 * 60 * minute;

/**
 * For a time at an outlet. The zone is named when the browser shows another
 * time. Without an outlet the time is that of the browser.
 */
export function zoneAt(
  intl: IntlShape,
  instant: string,
  outlet: Outlet | undefined,
) {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeZone = outlet?.timeZone ?? here;
  const timeIn = (zone: string) =>
    formatTime(intl, instant, { timeZone: zone });
  return { timeZone, hasZoneLabel: timeIn(timeZone) !== timeIn(here) };
}

/** "2 menit lalu" for a day, then "12 Des, 18.40". */
export function formatAge(
  intl: IntlShape,
  instant: string,
  outlet: Outlet | undefined,
): string {
  const minutes = Math.floor((Date.now() - Date.parse(instant)) / minute);
  const hours = Math.floor(minutes / 60);
  // Below zero when the clock here is slow.
  if (minutes < 1) return intl.formatMessage(messages.now);
  if (hours < 1) {
    return intl.formatMessage(messagesWithCount.minutes, { count: minutes });
  }
  if (hours < 24) {
    return intl.formatMessage(messagesWithCount.hours, { count: hours });
  }
  return formatShortDateTime(intl, instant, zoneAt(intl, instant, outlet));
}

export function formatLastSync(
  intl: IntlShape,
  { lastSyncAt }: Device,
  outlet: Outlet | undefined,
): string {
  return lastSyncAt === null
    ? intl.formatMessage(messages.never)
    : formatAge(intl, lastSyncAt, outlet);
}

/** "Tidak tersambung 8 hari", in whole days, for a device that is locked. */
export function formatSilence(
  intl: IntlShape,
  { lastContactAt }: Device,
): string {
  const days = Math.floor((Date.now() - Date.parse(lastContactAt)) / day);
  // The API locks it after seven, whatever the clock here says.
  return intl.formatMessage(messagesWithCount.silent, {
    count: Math.max(7, days),
  });
}

export function isConnectedToday(
  intl: IntlShape,
  { enrolledAt }: Device,
  outlet: Outlet | undefined,
): boolean {
  const { timeZone } = zoneAt(intl, enrolledAt, outlet);
  const dateOf = (time: string | number) =>
    intl.formatDate(time, { timeZone, dateStyle: "short" });
  return dateOf(enrolledAt) === dateOf(Date.now());
}

/**
 * Whether the sales are all in, as far as the API can know it. A till that is
 * offline goes on selling, so a contact says nothing about them for longer than
 * five minutes.
 */
export function useHasSentAll(device: Device | undefined): boolean {
  const contact = device ? Date.parse(device.lastContactAt) : 0;
  const secondsLeft = useCountdown(contact + 5 * minute);
  if (device?.state !== "active" || device.lastSyncAt === null) return false;
  const sync = Date.parse(device.lastSyncAt);
  return (
    secondsLeft > 0 &&
    // With more left the clock here is slow, and nobody can tell how old the
    // contact is.
    secondsLeft <= 6 * 60 &&
    // The API notes a contact at most once a minute.
    contact - sync <= 2 * minute &&
    sync >= Date.parse(device.enrolledAt)
  );
}

/**
 * "10 Des", the last day on which a revoked device can send its sales.
 * Undefined when that is over.
 */
export function formatLastDayForSales(
  intl: IntlShape,
  revokedAt: string,
  outlet: Outlet | undefined,
): string | undefined {
  const end = Date.parse(revokedAt) + 7 * day;
  if (Date.now() >= end) return undefined;
  const { timeZone } = zoneAt(intl, revokedAt, outlet);
  return intl.formatDate(end, { timeZone, day: "numeric", month: "short" });
}
