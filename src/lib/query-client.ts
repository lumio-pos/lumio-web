import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { getGetSessionQueryKey } from "./api/generated/endpoints.ts";
import { invalidateReads } from "./api/invalidate.ts";
import { ApiError, ApiTimeoutError, type ErrorCode } from "./api/request.ts";

const maxRetries = 2;

// What a write is refused with when the session in memory is out of date: the
// business is read-only by now, another tab has signed in again, or the role or
// the outlets of the person changed.
const outdatedSessionCodes: ErrorCode[] = [
  "E-100010",
  "E-110007",
  "E-110011",
  "E-130005",
  "E-180002",
];

export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (!(error instanceof ApiError && error.hasCode("E-110011"))) return;
        // The role lost the permission while its page was open. The shell says
        // so once it knows, and a page would only offer to try again. Several
        // lists can be refused at once, and one answer is enough for them.
        void client.refetchQueries(
          { queryKey: getGetSessionQueryKey() },
          { cancelRefetch: false },
        );
      },
    }),
    mutationCache: new MutationCache({
      onSuccess: () => markOtherPagesOld(client),
      onError: (error) => {
        // It can be stored although no answer came.
        if (error instanceof ApiError && error.isWithoutClearAnswer) {
          markOtherPagesOld(client);
        }
        readRightsAgain(client, error);
      },
    }),
    defaultOptions: {
      // By default a request waits without an error while the browser is
      // offline, and a write is sent later, when the user has moved on.
      mutations: { networkMode: "always" },
      queries: {
        networkMode: "always",
        // Off by default with this network mode.
        refetchOnReconnect: true,
        retry: (failureCount, error) =>
          failureCount < maxRetries &&
          !isClientError(error) &&
          !(error instanceof ApiTimeoutError),
      },
    },
  });
  return client;
}

/**
 * An answer can hold names of other records, such as the item of a stock level.
 * So a page that is not open now reads again when it shows.
 */
function markOtherPagesOld(client: QueryClient): void {
  void client.invalidateQueries({ type: "inactive", refetchType: "none" });
}

/**
 * Returns nothing to wait for. A mutation waits for what this callback returns
 * before it tells the form about the error.
 */
function readRightsAgain(client: QueryClient, error: Error): void {
  if (!(error instanceof ApiError)) return;
  if (outdatedSessionCodes.some((code) => error.hasCode(code))) {
    void client.refetchQueries({ queryKey: getGetSessionQueryKey() });
  }
  if (error.hasCode("E-180002")) {
    void invalidateReads(client, "/api/outlets", "/api/staff");
  }
}

// The server gives the same 4xx answer to the same request, so a retry only
// delays the message to the user.
function isClientError(error: Error) {
  return (
    error instanceof ApiError &&
    error.status !== null &&
    error.status >= 400 &&
    error.status < 500
  );
}
