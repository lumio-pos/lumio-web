import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** What the write of a setting does to the answer that was read before. */
export function keepSaved(queryClient: QueryClient, queryKey: QueryKey) {
  return {
    onSuccess: async (answer: unknown) => {
      // An older answer that is still on its way would replace this one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, answer);
    },
    // It can be saved although no answer came.
    onError: () => void queryClient.invalidateQueries({ queryKey }),
  };
}
