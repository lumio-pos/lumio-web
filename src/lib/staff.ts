import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "./api/all-pages.ts";
import { getListStaffQueryKey, listStaff } from "./api/generated/endpoints.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";
import { outletScope } from "./outlets.ts";

/**
 * Every profile that the person may see, by name, the deactivated ones
 * included. A person of some outlets sees the staff of those only.
 */
export function allStaffQuery(session: Session) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListStaffQueryKey(), "all", outletScope(session)],
    queryFn: ({ signal }) =>
      readAllPages((page) => listStaff({ ...page, sort: "name" }, { signal })),
    staleTime: 5 * 60 * 1000,
  });
}
