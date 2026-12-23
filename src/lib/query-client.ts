import { QueryClient } from "@tanstack/react-query";
import { ApiError, ApiTimeoutError } from "./api/request.ts";

const maxRetries = 2;

export function createQueryClient() {
  return new QueryClient({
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
