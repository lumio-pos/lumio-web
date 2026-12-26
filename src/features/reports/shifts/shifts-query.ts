import {
  infiniteQueryOptions,
  keepPreviousData,
  skipToken,
} from "@tanstack/react-query";
import {
  getListShiftsQueryKey,
  listShifts,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  ListShiftsParams,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../../lib/outlets.ts";

/**
 * The newest shifts first, fifty at a time. Without the params nothing is asked
 * for yet.
 */
export function shiftsQuery(
  session: Session,
  params: ListShiftsParams | undefined,
) {
  return infiniteQueryOptions({
    queryKey: [
      ...getListShiftsQueryKey(params),
      "in parts",
      outletScope(session),
    ],
    queryFn: params
      ? ({ pageParam: cursor, signal }) =>
          listShifts({ ...params, limit: 50, cursor }, { signal })
      : skipToken,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.nextCursor : undefined,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });
}
