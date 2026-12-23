import { QueryClient } from "@tanstack/react-query";

const maxRetries = 2;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          failureCount < maxRetries && !isClientError(error),
      },
    },
  });
}

// The server gives the same 4xx answer to the same request, so a retry only
// delays the message to the user.
function isClientError(error: Error) {
  return (
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}
