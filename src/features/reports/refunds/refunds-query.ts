import {
  infiniteQueryOptions,
  keepPreviousData,
  skipToken,
} from "@tanstack/react-query";
import {
  getListRefundsQueryKey,
  listRefunds,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  ListRefundsParams,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../../lib/outlets.ts";

/**
 * The newest refunds first, fifty at a time. Without the params nothing is asked
 * for yet.
 */
export function refundsQuery(
  session: Session,
  params: ListRefundsParams | undefined,
) {
  return infiniteQueryOptions({
    queryKey: [
      ...getListRefundsQueryKey(params),
      "in parts",
      outletScope(session),
    ],
    queryFn: params
      ? ({ pageParam, signal }) =>
          listRefunds({ ...params, limit: 50, cursor: pageParam }, { signal })
      : skipToken,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.nextCursor : undefined,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });
}
