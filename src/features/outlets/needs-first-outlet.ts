import type { QueryClient } from "@tanstack/react-query";
import {
  getGetStaffQueryKey,
  type GetStaffQueryResult,
} from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";

/**
 * Whether the person gets the form for the first outlet in place of Beranda. It
 * has no sidebar, so nobody may land there who cannot save it.
 */
export function needsFirstOutlet(
  queryClient: QueryClient,
  { staffId, permissions, outletIds, subscriptionStatus }: Session,
): boolean {
  // A person of some outlets cannot add one. The form is the first to ask, so
  // on the way to it nobody knows.
  const staff = queryClient.getQueryData<GetStaffQueryResult>(
    getGetStaffQueryKey(staffId),
  );
  return (
    outletIds.length === 0 &&
    permissions.includes("outlets.manage") &&
    // Without it nobody can tell who works in some outlets only.
    permissions.includes("staff.view") &&
    subscriptionStatus.sellingAllowed &&
    staff?.result.hasAllOutlets !== false
  );
}
