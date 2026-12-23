// The moment that the design draws: Sunday 20 December 2026 at 14.32.
export const now = new Date("2026-12-20T07:32:00.000Z");
export const sunday = "2026-12-20";

/** The instant that is so many minutes before `now`, as the API writes it. */
export function minutesAgo(minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}
