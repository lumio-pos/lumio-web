import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  useQuery,
} from "@tanstack/react-query";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import {
  getGetStaffQueryKey,
  getListStaffQueryKey,
  getStaff,
  listStaff,
} from "../../lib/api/generated/endpoints.ts";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import type {
  Outlet,
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";
import { outletScope, outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading } from "../../lib/query-state.ts";
import { allRolesQuery } from "../../lib/roles.ts";
import { openInvitationsQuery } from "./invitations.ts";
import type { StaffChoices } from "./staff-input.ts";
import { rolesToGive } from "./staff-rights.ts";

/** What the address says about the list. Without a status it holds the active. */
export type StaffFilters = { outletId?: string; status?: "inactive" };

/** One page of the people that the filters leave, by name. */
export function staffPageQuery(
  session: Session,
  { outletId, status }: StaffFilters,
  page: number,
) {
  const params = {
    page,
    pageSize,
    sort: "name",
    outletId,
    isActive: status !== "inactive",
  };
  return queryOptions({
    queryKey: [...getListStaffQueryKey(params), outletScope(session)],
    queryFn: ({ signal }) => listStaff(params, { signal }),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

/** One person, or null when the API finds nobody with this id. */
export function profileQuery(staffId: string) {
  return queryOptions({
    queryKey: getGetStaffQueryKey(staffId),
    queryFn: async ({ signal }) => {
      try {
        return await getStaff(staffId, { signal });
      } catch (error) {
        // An error would be gone for as long as the page asks again.
        if (error instanceof ApiError && error.hasCode("E-160001")) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

/** What the ids of a profile stand for. */
export type StaffNames = {
  /** Undefined without the permission, while they load and when that failed. */
  roles: Role[] | undefined;
  /** By name, the archived ones included. Undefined like the roles. */
  outlets: Outlet[] | undefined;
};

/** What the page shows beside the profiles themselves. */
export function useStaffLookups(session: Session) {
  const canViewRoles = session.permissions.includes("roles.view");
  const canViewOutlets = session.permissions.includes("outlets.view");
  const canManage = session.permissions.includes("staff.manage");
  const roles = useQuery({ ...allRolesQuery, enabled: canViewRoles });
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: canViewOutlets,
  });
  const invitations = useQuery({
    ...openInvitationsQuery(session),
    enabled: canManage,
  });
  const asked = [
    ...(canViewRoles ? [roles] : []),
    ...(canViewOutlets ? [outlets] : []),
    ...(canManage ? [invitations] : []),
  ];
  // A role that lost a permission can still have the answer in the cache.
  const names: StaffNames = {
    roles: canViewRoles ? roles.data?.rows : undefined,
    outlets: canViewOutlets ? outlets.data : undefined,
  };
  return {
    names,
    // Empty without the permission: an invited person then looks like others.
    invitations: canManage ? invitations.data?.rows : [],
    areLoading: asked.some(isLoading),
    failed: asked.filter(hasFailed),
  };
}

/** What the form offers. It follows the rights of the person. */
export function useStaffChoices(
  session: Session,
  profile?: Staff,
): StaffChoices {
  // Who loses the right to a list keeps the form with what was read before.
  const roles =
    useQuery({
      ...allRolesQuery,
      enabled: session.permissions.includes("roles.view"),
    }).data?.rows ?? [];
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: session.permissions.includes("outlets.view"),
    // The boxes stay while those of other outlets are on their way.
    placeholderData: keepPreviousData,
  });
  const canGiveAll = useWorksInAllOutlets(session) !== false;
  const given = rolesToGive(roles, session);
  return {
    roles: roles.filter(
      // The present role is no gift.
      (role) => role.id === profile?.roleId || given.includes(role),
    ),
    outlets: outlets.data?.filter(({ isActive }) => isActive) ?? [],
    canGiveAll,
    // The API refuses one that a person of some outlets has lost since.
    heldOutletIds: (profile?.outletIds ?? []).filter(
      (id) => canGiveAll || session.outletIds.includes(id),
    ),
  };
}

/**
 * After a write to a profile, which can end its invitation. The answer to one
 * that failed can have got lost, and what refused it can be a role or an outlet
 * that changed in the meantime.
 */
export function readStaffAgain(queryClient: QueryClient, error: Error | null) {
  const others = error ? ["/api/roles", "/api/outlets"] : [];
  return invalidateReads(
    queryClient,
    "/api/staff",
    "/api/invitations",
    ...others,
  );
}
