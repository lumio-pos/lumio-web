import { useQuery } from "@tanstack/react-query";
import type { List } from "../../lib/api/all-pages.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../lib/query-state.ts";
import { allStaffQuery } from "../../lib/staff.ts";

export type StaffNames = {
  isLoading: boolean;
  /** By the id of the profile. A person of some outlets does not see all. */
  byId: Map<string, string> | undefined;
};

/** Who made an entry. Undefined for a role that may not see the staff. */
export function useStaffNames(session: Session): StaffNames | undefined {
  const canView = session.permissions.includes("staff.view");
  const staff = useQuery({
    ...allStaffQuery(session),
    select: toNames,
    enabled: canView,
  });
  return canView
    ? { isLoading: isLoading(staff), byId: staff.data }
    : undefined;
}

const toNames = ({ rows }: List<Staff>) =>
  new Map(rows.map(({ id, name }) => [id, name]));
