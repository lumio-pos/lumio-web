const repeatAfterMs = 2 * 60 * 1000;
const requestsPerWindow = 3;

/**
 * Knows when a code or a link can be asked for again, per address. The server
 * answers a request that comes too early like any other but sends no mail.
 */
export function createRequestLimit(windowMs: number) {
  const requests = new Map<string, number[]>();

  // A time that is still to come means that the clock was set back. The wait
  // would grow by the same amount, so such a request no longer counts.
  const pastRequests = (email: string) =>
    (requests.get(toKey(email)) ?? []).filter((time) => time <= Date.now());

  return {
    record(email: string): void {
      const times = [...pastRequests(email), Date.now()];
      requests.set(toKey(email), times.slice(-requestsPerWindow));
    },
    /** The time in milliseconds, in the past when nothing has to wait. */
    opensAt(email: string): number {
      const times = pastRequests(email);
      const last = times.at(-1);
      if (last === undefined) return 0;
      const oldestOfFullWindow = times.at(-requestsPerWindow);
      return Math.max(
        last + repeatAfterMs,
        oldestOfFullWindow === undefined ? 0 : oldestOfFullWindow + windowMs,
      );
    },
  };
}

// The server trims an address and makes it lowercase.
function toKey(email: string) {
  return email.trim().toLowerCase();
}
