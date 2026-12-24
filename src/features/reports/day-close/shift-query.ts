import { queryOptions } from "@tanstack/react-query";
import {
  getGetShiftReportQueryKey,
  getShiftReport,
} from "../../../lib/api/generated/endpoints.ts";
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
