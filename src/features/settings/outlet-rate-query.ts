import { queryOptions } from "@tanstack/react-query";
import {
  getGetOutletBillSettingsQueryKey,
  getOutletBillSettings,
} from "../../lib/api/generated/endpoints.ts";
import { inTurn } from "./in-turn.ts";

/** Whether an outlet has a rate of its own. No list of the API says it. */
export function outletRateQuery(outletId: string) {
  return queryOptions({
    queryKey: getGetOutletBillSettingsQueryKey(outletId),
    queryFn: ({ signal }) =>
      inTurn(() => getOutletBillSettings(outletId, { signal })),
    staleTime: 5 * 60_000,
  });
}
