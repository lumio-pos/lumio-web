import { type QueryClient, queryOptions } from "@tanstack/react-query";
import {
  getGetRoleQueryKey,
  getRole,
} from "../../lib/api/generated/endpoints.ts";
import { nullOn } from "../../lib/api/null-on.ts";
import { allRolesQuery } from "../../lib/roles.ts";

/** Every role, that of the owner first. */
export const rolesQuery = queryOptions({
  ...allRolesQuery,
  select: ({ rows }) =>
    [...rows].sort((a, b) => Number(b.isOwner) - Number(a.isOwner)),
  staleTime: 60 * 1000,
});

/**
 * One role, or null when there is none. The list has the role already when the
 * person comes from there.
 */
export function roleQuery(queryClient: QueryClient, roleId: string) {
  return queryOptions({
    // Not the key of the generated query, which holds the whole answer.
    queryKey: [...getGetRoleQueryKey(roleId), "role"],
    queryFn: ({ signal }) =>
      nullOn(
        "E-130003",
        getRole(roleId, { signal }).then(({ result }) => result),
      ),
    initialData: () =>
      queryClient
        .getQueryData(allRolesQuery.queryKey)
        ?.rows.find(({ id }) => id === roleId),
    initialDataUpdatedAt: () =>
      queryClient.getQueryState(allRolesQuery.queryKey)?.dataUpdatedAt,
  });
}
