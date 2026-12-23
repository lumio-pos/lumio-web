import { queryOptions } from "@tanstack/react-query";
import {
  getListShiftsQueryKey,
  listShifts,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  ShiftListBody,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../lib/outlets.ts";

const params = { status: "open", limit: 200 } as const;

/**
 * How many shifts are open, by the id of the outlet. An outlet without one is
 * left out. Undefined when the shifts do not fit on one page, because a count
 * could then be too low.
 */
export function openShiftsQuery(session: Session) {
  return queryOptions({
    queryKey: [...getListShiftsQueryKey(params), outletScope(session)],
    queryFn: ({ signal }) => listShifts(params, { signal }),
    select: countByOutlet,
    staleTime: 60 * 1000,
  });
}

function countByOutlet({ meta, result }: ShiftListBody) {
  if (meta.hasMore) return undefined;
  const counts = new Map<string, number>();
  for (const { outletId } of result) {
    counts.set(outletId, (counts.get(outletId) ?? 0) + 1);
  }
  return counts;
}
