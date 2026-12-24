import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  forceCloseShift,
  getGetShiftReportQueryKey,
  getShift,
  getShiftReport,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  Shift,
  ShiftForceCloseRequest,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../../lib/api/invalidate.ts";
import { ApiError } from "../../../lib/api/request.ts";

/**
 * Null for a shift that the API does not find, because an error goes away as
 * soon as the query asks again.
 */
export function shiftQuery(shiftId: string) {
  return queryOptions({
    // Not the key of the generated query, which holds another answer.
    queryKey: [...getGetShiftReportQueryKey(shiftId), "or null"],
    queryFn: async ({ signal }) => {
      try {
        return (await getShiftReport(shiftId, { signal })).result;
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-150001")) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
  });
}

/** Closes a shift in place of its till. Answers with the closed shift. */
export function useCloseShift({ id, outletId }: Shift) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ShiftForceCloseRequest) => {
      try {
        return (await forceCloseShift(id, input)).result;
      } catch (error) {
        const isClosed = error instanceof ApiError && error.hasCode("E-150003");
        if (!isClosed) throw error;
        // By the till, by a colleague, or by a try of ours without an answer.
        return (await getShift(id)).result;
      }
    },
    onSuccess: ({ shift, cashBreakdown, tenderTotals }) =>
      queryClient.setQueryData(
        shiftQuery(id).queryKey,
        (report) => report && { ...report, shift, cashBreakdown, tenderTotals },
      ),
    onSettled: () =>
      void invalidateReads(
        queryClient,
        "/api/shifts",
        `/api/outlets/${outletId}/day-close-reports`,
      ),
  });
}
