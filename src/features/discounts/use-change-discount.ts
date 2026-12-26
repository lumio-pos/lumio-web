import { useQueryClient } from "@tanstack/react-query";
import { useUpdateDiscount } from "../../lib/api/generated/endpoints.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { discountsQuery } from "./discounts-query.ts";

/** Changes a discount, or turns it off or on, and reads the list again. */
export function useChangeDiscount(onSuccess?: () => void) {
  const queryClient = useQueryClient();
  return useUpdateDiscount({
    mutation: {
      onSuccess: ({ result }) => {
        // The list can take long or fail. Until then it would show the old
        // values, and so would a form that is opened from it.
        queryClient.setQueryData(
          discountsQuery.queryKey,
          (list) =>
            list && {
              ...list,
              rows: list.rows.map((row) =>
                row.id === result.id ? result : row,
              ),
            },
        );
        onSuccess?.();
      },
      // After a failure too: the change can be stored although no answer came.
      onSettled: () => void invalidateReads(queryClient, "/api/discounts"),
    },
  });
}
