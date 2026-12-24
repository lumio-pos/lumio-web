const repeatAfterMs = 2 * 60 * 1000;
const requestsPerWindow = 3;

/**
 * Asks for a code or a link, and knows when the next one can be asked for, per
 * address. The server answers a request that comes too early like any other but
 * sends no mail.
 */
export function createRequestLimit<Rest extends unknown[]>(
  windowMs: number,
  send: (email: string, ...rest: Rest) => Promise<unknown>,
) {
  const requests = new Map<string, number[]>();
  const openRequests = new Map<string, Promise<void>>();

  // A time that is still to come means that the clock was set back. The wait
  // would grow by the same amount, so such a request no longer counts.
  const pastRequests = (email: string) =>
    (requests.get(toKey(email)) ?? []).filter((time) => time <= Date.now());

  /** The time in milliseconds, in the past when nothing has to wait. */
  function opensAt(email: string): number {
    const times = pastRequests(email);
    const last = times.at(-1);
    if (last === undefined) return 0;
    const oldestOfFullWindow = times.at(-requestsPerWindow);
    return Math.max(
      last + repeatAfterMs,
      oldestOfFullWindow === undefined ? 0 : oldestOfFullWindow + windowMs,
    );
  }

  async function sendAndRecord(email: string, ...rest: Rest) {
    if (opensAt(email) > Date.now()) return;
    await send(email, ...rest);
    const times = [...pastRequests(email), Date.now()];
    requests.set(toKey(email), times.slice(-requestsPerWindow));
  }

  /** Sends nothing while the wait of the address runs. */
  function ask(email: string, ...rest: Rest): Promise<void> {
    // The wait begins with the answer, so until then another press gets the
    // same request, also from a page that was opened again.
    const key = toKey(email);
    const request =
      openRequests.get(key) ??
      sendAndRecord(email, ...rest).finally(() => openRequests.delete(key));
    openRequests.set(key, request);
    return request;
  }

  return { ask, opensAt };
}

// The server trims an address and makes it lowercase.
function toKey(email: string) {
  return email.trim().toLowerCase();
}
