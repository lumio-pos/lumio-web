import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";

/** What the write of a setting does to the answer that was read before. */
export function keepSaved(queryClient: QueryClient, queryKey: QueryKey) {
  return {
    onSuccess: async (answer: unknown) => {
      // An older answer that is still on its way would replace this one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, answer);
    },
    onError: (error: Error) => readAgain(queryClient, queryKey, error),
  };
}

/** Reads what a write that failed says about the answers in memory. */
export function readAgain(
  queryClient: QueryClient,
  queryKey: QueryKey,
  error: Error,
) {
  // It can be saved although no answer came.
  void queryClient.invalidateQueries({ queryKey });
  // Somebody has archived the outlet, so it is no choice any more.
  if (error instanceof ApiError && error.hasCode("E-180004")) {
    void invalidateReads(queryClient, "/api/outlets");
  }
}
