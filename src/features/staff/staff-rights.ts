import type { List } from "../../lib/api/all-pages.ts";
import type {
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";

/** The API lets nobody give a role that holds more than their own. */
export function rolesToGive(roles: Role[], { permissions }: Session): Role[] {
  return roles.filter((role) =>
    role.permissions.every((permission) => permissions.includes(permission)),
  );
}

/**
 * Whether the person may change a profile, its PIN and its state. The API
 * refuses it when the role of the profile holds a permission that the person
 * lacks. As long as that role is unknown nobody can tell, and a button could
 * turn out to be refused.
 */
export function mayChange(
  profile: Staff,
  roles: Role[] | undefined,
  session: Session,
): boolean {
  if (!session.permissions.includes("staff.manage")) return false;
  // Their own profile too, also for a role that may not read the roles.
  if (profile.roleId === session.role.id) return true;
  const role = roles?.find(({ id }) => id === profile.roleId);
  return role !== undefined && rolesToGive([role], session).length === 1;
}

/**
 * Whether this is the last owner who can open the back office and works in all
 * outlets. The API refuses to take the role or an outlet from such a profile.
 * False when somebody else could be one who is not in the list.
 */
export function isLastOwner(
  profile: Staff,
  everybody: List<Staff>,
  roles: Role[],
): boolean {
  const isOwner = ({ roleId }: Staff) =>
    roles.some(
      ({ id, isOwner: hasEverything }) => hasEverything && id === roleId,
    );
  // A person who works in some outlets does not see those who work in all.
  const seesEverybody = profile.hasAllOutlets && everybody.isComplete;
  return (
    seesEverybody &&
    isOwner(profile) &&
    !everybody.rows.some(
      (other) =>
        other.id !== profile.id &&
        other.isActive &&
        other.hasBackOfficeAccess &&
        other.hasAllOutlets &&
        isOwner(other),
    )
  );
}

/** What most new people are hired for: the role that sells and does the least. */
export function usualRole(roles: Role[]): Role | undefined {
  return roles
    .filter(({ permissions }) => permissions.includes("sales.sell"))
    .sort((a, b) => a.permissions.length - b.permissions.length)[0];
}
