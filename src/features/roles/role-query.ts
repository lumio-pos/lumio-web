import { type QueryClient, queryOptions } from "@tanstack/react-query";
import {
  getGetRoleQueryKey,
  getRole,
} from "../../lib/api/generated/endpoints.ts";
import { allRolesQuery } from "../../lib/roles.ts";

/** One role. The list has it already when the person comes from there. */
export function roleQuery(queryClient: QueryClient, roleId: string) {
  return queryOptions({
    queryKey: getGetRoleQueryKey(roleId),
    queryFn: async ({ signal }) => (await getRole(roleId, { signal })).result,
    staleTime: 60 * 1000,
    initialData: () =>
      queryClient
        .getQueryData(allRolesQuery.queryKey)
        ?.rows.find(({ id }) => id === roleId),
    initialDataUpdatedAt: () =>
      queryClient.getQueryState(allRolesQuery.queryKey)?.dataUpdatedAt,
  });
}
