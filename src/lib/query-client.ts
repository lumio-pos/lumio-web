import { MutationCache, QueryClient } from "@tanstack/react-query";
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
    mutationCache: new MutationCache({
      onError: (error) => readRightsAgain(client, error),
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
 * Returns nothing to wait for. A mutation waits for what this callback returns
 * before it tells the form about the error.
 */
function readRightsAgain(client: QueryClient, error: Error): void {
  if (!(error instanceof ApiError)) return;
  if (outdatedSessionCodes.some((code) => error.hasCode(code))) {
    // Not invalidateReads: after a failure the session would stay marked as old,
    // and no page would open until it is read.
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
