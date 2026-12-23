import type { QueryClient } from "@tanstack/react-query";

/**
 * Reads again what stands at these addresses and below them, after a write that
 * changed it. What is on the screen is read at once, the rest when it shows
 * again. The key of a list does not reach its records by itself: the address of
 * a record is another first element.
 */
export function invalidateReads(
  queryClient: QueryClient,
  ...paths: string[]
): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey: [address] }) =>
      typeof address === "string" &&
      paths.some((path) => address === path || address.startsWith(`${path}/`)),
  });
}
