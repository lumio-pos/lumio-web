import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateExpense as useCreate,
  useDeleteExpense as useDelete,
} from "../../../lib/api/generated/endpoints.ts";
import { invalidateReads } from "../../../lib/api/invalidate.ts";

/** What every write does with its answer. */
function useReadAgain() {
  const queryClient = useQueryClient();
  return {
    // After a failure too: the API can have done what it gave no answer to.
    onSettled: () =>
      void invalidateReads(queryClient, "/api/expenses", "/api/reports/profit"),
  };
}

export function useCreateExpense() {
  return useCreate({ mutation: useReadAgain() });
}

export function useDeleteExpense() {
  return useDelete({ mutation: useReadAgain() });
}
