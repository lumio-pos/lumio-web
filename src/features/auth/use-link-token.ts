import { useMatch, useRouterState } from "@tanstack/react-router";

/**
 * The token of a mailed link, null when the link is cut or changed. Follows
 * the address, because a second link opened in the same tab keeps the document
 * and changes only the fragment.
 */
export function useLinkToken(): string | null {
  const pathname = useMatch({
    strict: false,
    select: (match) => match.pathname,
  });
  return useRouterState({
    select: ({ location, resolvedLocation }) => {
      // On the way out `location` is already the next page, while this one
      // stays on the screen until that page is loaded.
      const own = location.pathname === pathname ? location : resolvedLocation;
      return /^token=([0-9a-f]{64})$/.exec(own?.hash ?? "")?.[1] ?? null;
    },
  });
}
