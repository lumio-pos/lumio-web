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
export function businessDateAt(
  now: Date,
  { timeZone, businessDayCutoff }: BusinessDay,
): string {
  const [hours, minutes] = businessDayCutoff.split(":").map(Number);
  const minutesFromUtc = (utcOffsetHours[timeZone] - hours) * 60 - minutes;
  return toUtcDate(now.getTime() + minutesFromUtc * minuteMs);
}

export function addDays(date: string, days: number): string {
  // A date without a time is read as midnight UTC, where every day has 24 hours.
  return toUtcDate(Date.parse(date) + days * dayMs);
}

function toUtcDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
