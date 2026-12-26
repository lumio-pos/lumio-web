import type { Outlet } from "./api/generated/model/index.valibot.ts";

// None of the three has summer time.
const utcOffsetHours: Record<Outlet["timeZone"], number> = {
  "Asia/Jakarta": 7,
  "Asia/Makassar": 8,
  "Asia/Jayapura": 9,
};

const minuteMs = 60 * 1000;
const dayMs = 24 * 60 * minuteMs;

type BusinessDay = Pick<Outlet, "timeZone" | "businessDayCutoff">;

/**
 * The business date of an outlet at an instant, such as "2026-12-20". It starts
 * at the cut-off and not at midnight.
 *
 * While a change of the zone or the cut-off waits for its start, the API gives
 * only the new values. The date can then be a day off in the hours between the
 * old start of a day and the new one.
 */
export function businessDateAt(now: Date, day: BusinessDay): string {
  return toUtcDate(now.getTime() + aheadOfUtc(day));
}

/**
 * The instant from which a new zone or cut-off counts, worked out as the API
 * does after a save: not before the next start of a business date under the
 * values in force, and only when the new values start one too.
 */
export function businessDayChangeAt(
  now: Date,
  inForce: BusinessDay,
  changed: BusinessDay,
): Date {
  const nextStart = firstStartFrom(now.getTime() + 1, inForce);
  return new Date(firstStartFrom(nextStart, changed));
}

function firstStartFrom(time: number, day: BusinessDay): number {
  const ahead = aheadOfUtc(day);
  return Math.ceil((time + ahead) / dayMs) * dayMs - ahead;
}

/** By how many milliseconds a business date starts before the same UTC date. */
function aheadOfUtc({ timeZone, businessDayCutoff }: BusinessDay): number {
  const [hours, minutes] = businessDayCutoff.split(":").map(Number);
  return ((utcOffsetHours[timeZone] - hours) * 60 - minutes) * minuteMs;
}

/**
 * The calendar date at an instant, for what has no outlet and so no cut-off. The
 * zone is one of the outlets or the one of the browser, as `zoneOfOutlets` gives
 * it.
 */
export function dateAt(now: Date, timeZone: string): string {
  const minutesAhead = isOutletZone(timeZone)
    ? utcOffsetHours[timeZone] * 60
    : -now.getTimezoneOffset();
  return toUtcDate(now.getTime() + minutesAhead * minuteMs);
}

/** The instant at which such a date starts. */
export function startOfDate(date: string, timeZone: string): Date {
  return isOutletZone(timeZone)
    ? new Date(Date.parse(date) - utcOffsetHours[timeZone] * 60 * minuteMs)
    : // With a time and no zone it is read in the one of the browser.
      new Date(`${date}T00:00`);
}

function isOutletZone(timeZone: string): timeZone is Outlet["timeZone"] {
  return Object.hasOwn(utcOffsetHours, timeZone);
}

/**
 * The first and the last date that the outlets call today. They differ while a
 * new day has started in some of them only. Needs at least one outlet.
 */
export function todayRange(outlets: { today: string }[]) {
  const dates = outlets.map(({ today }) => today).sort();
  return { from: dates[0], to: dates[dates.length - 1] };
}

export function addDays(date: string, days: number): string {
  // A date without a time is read as midnight UTC, where every day has 24 hours.
  return toUtcDate(Date.parse(date) + days * dayMs);
}

function toUtcDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
