import { queryOptions } from "@tanstack/react-query";
import {
  getListOutletsQueryKey,
  listOutlets,
} from "./api/generated/endpoints.ts";
import type { Outlet, Session } from "./api/generated/model/index.valibot.ts";

const pageSize = 200;

/**
 * Belongs in the key of every answer that covers the outlets of the person.
 * The session is read more often than the rest, and an answer for the outlets
 * of before must not stand beside one for those of now.
 */
export function outletScope({ outletIds }: Session): string[] {
  // The API promises no order.
  return [...outletIds].sort();
}

/** Every outlet the person works in, by name, the archived ones included. */
export function outletsQuery(session: Session) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListOutletsQueryKey(), "all", outletScope(session)],
    queryFn: ({ signal }) => readAllOutlets(signal),
    staleTime: 5 * 60 * 1000,
  });
}

async function readAllOutlets(signal: AbortSignal): Promise<Outlet[]> {
  const outlets: Outlet[] = [];
  for (let page = 1; ; page += 1) {
    const { result, meta } = await listOutlets({ page, pageSize }, { signal });
    outlets.push(...result);
    // Every list by page has a total. Its type is optional, because all answers
    // share one type of `meta`.
    if (page * pageSize >= (meta.total ?? 0)) return outlets;
  }
}

export const zoneLabels: Record<Outlet["timeZone"], string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};
