import {
  type QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  getGetSessionQueryKey,
  getSession,
} from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError, forgetCsrfToken } from "../../lib/api/request.ts";
import { forgetDrafts } from "../../lib/drafts.ts";
import { forgetLastPage, startAddress } from "./return-path.ts";

export const sessionQuery = queryOptions({
  queryKey: getGetSessionQueryKey(),
  queryFn: async ({ client, signal }) => {
    const { result } = await getSession({ signal });
    const last = client.getQueryData<Session>(getGetSessionQueryKey());
    // All tabs share the cookie, so another account may have signed in in one of
    // them. The data of the last one goes before the new session shows.
    if (last && last.accountId !== result.accountId) removeOtherQueries(client);
    return result;
  },
  // The focus of the window asks again, not every page that reads the session.
  staleTime: Infinity,
  refetchOnWindowFocus: "always",
  // One try can wait 30 seconds, and the page offers "Coba lagi" itself.
  retry: false,
  // The guard has just asked when it sends a signed-out person to a page that
  // reads the session too.
  retryOnMount: false,
});

/** For the `beforeLoad` of the pages behind sign-in. */
export async function requireSession(queryClient: QueryClient): Promise<void> {
  try {
    // The static time, because a check that failed marks the session as old. It
    // still counts until the API says that it is over.
    await queryClient.query({ ...sessionQuery, staleTime: "static" });
  } catch (error) {
    if (error instanceof ApiError && error.hasCode("E-110006")) {
      redirect({ to: "/sign-in", throw: true });
    }
    throw error;
  }
}

// In memory only, so a reload follows the session again.
const ignoringClients = new WeakSet<QueryClient>();

/**
 * For the end of a mailed link. The browser may still hold the session of
 * somebody else, and the pages for signed-out people must not open it. Holds
 * until the next sign-in.
 */
export function ignoreSession(queryClient: QueryClient): void {
  ignoringClients.add(queryClient);
  forgetSession(queryClient);
}

export function startSession(queryClient: QueryClient, session: Session): void {
  ignoringClients.delete(queryClient);
  removeOtherQueries(queryClient);
  // The answer of a request that still runs would bring back the session of
  // before the sign-in.
  void queryClient.cancelQueries(sessionQuery);
  queryClient.setQueryData(sessionQuery.queryKey, session);
}

// Not clear(): a page that already reads the session would stay with the
// removed query and never hear of the next session.
function removeOtherQueries(queryClient: QueryClient): void {
  const [sessionKey] = getGetSessionQueryKey();
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== sessionKey,
  });
}

export function forgetSession(queryClient: QueryClient): void {
  // The open pages hear nothing of clear() and would keep the old session.
  queryClient.getQueryCache().find(sessionQuery)?.reset();
  queryClient.clear();
  forgetCsrfToken();
  forgetLastPage(queryClient);
  forgetDrafts(queryClient);
}

/** For the pages behind sign-in. Undefined from the end of the session on. */
export function useSession(): Session | undefined {
  // After the end the sign-in page reads the session again. The page that is
  // still open until then must not do it too.
  const { data } = useQuery({
    ...sessionQuery,
    enabled: ({ state }) => state.data !== undefined,
  });
  return data;
}

/** Reads the session beside a page for signed-out people and opens the app when there is one. */
export function useLeaveWhenSignedIn({ enabled } = { enabled: true }): void {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isFollowing = enabled && !ignoringClients.has(queryClient);
  // Not `enabled`, which asks again each time a page turns it back on.
  const { data: session } = useQuery({
    ...sessionQuery,
    subscribed: isFollowing,
  });
  const accountId = isFollowing ? session?.accountId : undefined;

  useEffect(() => {
    if (accountId === undefined) return;
    void navigate({
      href: startAddress(queryClient, accountId),
      replace: true,
    });
  }, [accountId, navigate, queryClient]);
}
