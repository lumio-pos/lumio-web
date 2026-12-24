import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import type {
  Outlet,
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { shortName, useBusinessName } from "../../lib/display-name.ts";

const messages = defineMessages({
  allOutlets: { id: "staff.outlets.all", defaultMessage: "Semua outlet" },
});
const countMessage = defineMessage<{ count: number }>({
  id: "staff.outlets.count",
  defaultMessage: "{count, number} outlet",
});
const archivedMessage = defineMessage<{ name: string }>({
  id: "staff.outlets.archived",
  defaultMessage: "{name} (diarsipkan)",
});

/** Undefined for a role that the person cannot look up. */
export function roleName(
  { roleId }: Staff,
  roles: Role[] | undefined,
  { role: ownRole }: Session,
): string | undefined {
  // The session names the own role also for somebody without roles.view.
  return [...(roles ?? []), ownRole].find(({ id }) => id === roleId)?.name;
}

/** Undefined when one of the outlets has no name to show. */
export function outletNames(
  intl: IntlShape,
  { outletIds }: Staff,
  outlets: Outlet[] | undefined,
): string[] | undefined {
  const known = outlets?.filter(({ id }) => outletIds.includes(id));
  if (known?.length !== outletIds.length) return undefined;
  return known.map(({ name, isActive }) =>
    isActive ? name : intl.formatMessage(archivedMessage, { name }),
  );
}

/** "Semua outlet", one or two names, or how many there are. */
export function describeOutlets(
  intl: IntlShape,
  { hasAllOutlets, outletIds }: Staff,
  names: string[] | undefined,
): string {
  if (hasAllOutlets) return intl.formatMessage(messages.allOutlets);
  if (names && names.length <= 2) return names.join(", ");
  return intl.formatMessage(countMessage, { count: outletIds.length });
}

/**
 * What to call a person in a sentence. Sign-up names the profile of the owner
 * after the business, and the first word of that is no name.
 */
export function useShortName(): (name: string) => string {
  const businessName = useBusinessName();
  return (name) =>
    // Nobody can tell before the business has answered.
    businessName === undefined || name === businessName
      ? name
      : shortName(name);
}
