import { useQuery } from "@tanstack/react-query";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import type { List } from "../../../lib/api/all-pages.ts";
import { devicesQuery } from "../../../lib/devices.ts";
import { isLoading } from "../../../lib/query-state.ts";
import { allStaffQuery } from "../../../lib/staff.ts";

type Named = { id: string; name: string };

export type SellerNames = ReturnType<typeof useSellerNames>;

/**
 * Who sold and on which till. A sale has only their ids, and a person of some
 * outlets does not see everybody, so a name can stay unknown.
 */
export function useSellerNames(session: Session) {
  const canSeeStaff = session.permissions.includes("staff.view");
  const canSeeTills = session.permissions.includes("devices.view");
  const staff = useQuery({
    ...allStaffQuery(session),
    select: toNames,
    enabled: canSeeStaff,
  });
  const tills = useQuery({
    ...devicesQuery(session),
    select: toNames,
    enabled: canSeeTills,
  });
  return {
    canSeeAny: canSeeStaff || canSeeTills,
    isLoading:
      (canSeeStaff && isLoading(staff)) || (canSeeTills && isLoading(tills)),
    // The cache can still hold what the role may no longer see.
    staff: canSeeStaff ? staff.data : undefined,
    tills: canSeeTills ? tills.data : undefined,
  };
}

function toNames({ rows }: List<Named>): Map<string, string> {
  return new Map(rows.map(({ id, name }) => [id, name]));
}
