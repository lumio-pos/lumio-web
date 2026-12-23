import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "./api/all-pages.ts";
import { getListRolesQueryKey, listRoles } from "./api/generated/endpoints.ts";

/** Every role of the business, the oldest first. */
export const allRolesQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListRolesQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) =>
      listRoles({ ...page, sort: "createdAt" }, { signal }),
    ),
  staleTime: 5 * 60 * 1000,
});
