import type { QueryClient } from "@tanstack/react-query";

type LastPage = { accountId: string; href: string };

// In memory only: an address tells what the person was looking at, so it must
// not reach the URL of the sign-in page, the history or web storage.
const lastPages = new WeakMap<QueryClient, LastPage>();

/** Keeps the page that a session ended on for the next one of its account. */
export function keepLastPage(queryClient: QueryClient, page: LastPage): void {
  lastPages.set(queryClient, page);
}

export function forgetLastPage(queryClient: QueryClient): void {
  lastPages.delete(queryClient);
}

/**
 * Where a session starts: on the page that the last one of the same account
 * ended on, or else at `/`. Another account must never get to that page.
 */
export function startAddress(
  queryClient: QueryClient,
  accountId: string,
): string {
  const lastPage = lastPages.get(queryClient);
  return lastPage?.accountId === accountId ? lastPage.href : "/";
}
