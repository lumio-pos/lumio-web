import { type LinkProps, useRouter } from "@tanstack/react-router";
import { createContext, useContext, useState } from "react";

/**
 * How the person left a list, by the address of the page that was opened from
 * it. The shell holds it, so it goes with the session.
 */
export const LeftListsContext = createContext<Map<string, object> | undefined>(
  undefined,
);

/**
 * For the links that leave a page for the list above it, such as Batal. They
 * lead to the list as the person left it, with its filters and its page, also
 * when the person comes back to the page from one below it.
 */
export function useListLink(
  to: LinkProps["to"],
  /** For a page that was opened by its address, such as the outlet it is of. */
  search: Record<string, unknown> = {},
) {
  const router = useRouter();
  const leftLists = useContext(LeftListsContext);
  const [leftSearch] = useState(() => {
    // While a page mounts, the resolved location is still the one before it.
    const { location, resolvedLocation: cameFrom } = router.state;
    // The whole address: a form can have its outlet in the search.
    const page = `${to} ${location.href}`;
    if (!cameFrom || cameFrom.pathname !== to) return leftLists?.get(page);
    leftLists?.set(page, cameFrom.search);
    return cameFrom.search;
  });
  return {
    to,
    // The types know the search of a route only by its literal address.
    search: (leftSearch ?? search) as never,
    // Or the router calls the list the open page.
    activeOptions: { exact: true },
  };
}
