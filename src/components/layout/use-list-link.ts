import { type LinkProps, useRouter } from "@tanstack/react-router";
import { useState } from "react";

/**
 * For the links that leave a page for the list above it, such as Batal. They
 * lead to the list as the person left it, with its filters and its page.
 */
export function useListLink(
  to: LinkProps["to"],
  /** For a page that was opened by its address, such as the outlet it is of. */
  search: Record<string, unknown> = {},
) {
  const router = useRouter();
  // While a page mounts, the last resolved location is still the one before it.
  const [cameFrom] = useState(() => router.state.resolvedLocation);
  return {
    to,
    // The types know the search of a route only by its literal address.
    search: (cameFrom?.pathname === to ? cameFrom?.search : search) as never,
    // Or the router calls the list the open page.
    activeOptions: { exact: true },
  };
}
