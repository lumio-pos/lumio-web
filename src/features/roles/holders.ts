import { useQuery } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from "react-intl";
import type {
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import { isLoading } from "../../lib/query-state.ts";
import { allStaffQuery } from "../../lib/staff.ts";

const nameMessages = defineMessages<{
  self: { name: string };
  deactivated: { name: string };
}>({
  self: { id: "roles.holder.self", defaultMessage: "{name} (kamu)" },
  deactivated: {
    id: "roles.holder.deactivated",
    defaultMessage: "{name} (nonaktif)",
  },
});

const sentenceMessages = defineMessages<{
  everywhere: { count: number; names: string };
  inScope: { count: number; names: string };
  firstThree: { names: string; count: number };
}>({
  everywhere: {
    id: "roles.holders.everywhere",
    defaultMessage: "Dipakai {count, number} staf: {names}.",
  },
  inScope: {
    id: "roles.holders.inScope",
    defaultMessage: "Dipakai {count, number} staf di outletmu: {names}.",
  },
  firstThree: {
    id: "roles.holders.firstThree",
    defaultMessage: "{names} dan {count, number} lainnya",
  },
});
const nobodyMessage = defineMessage({
  id: "roles.holders.nobody",
  defaultMessage: "Belum dipakai.",
});

export type Holders = ReturnType<typeof useHolders>;

/** Who holds which role, as far as the person may see it. */
export function useHolders(session: Session, { staleTime = 60 * 1000 } = {}) {
  const intl = useIntl();
  const canView = session.permissions.includes("staff.view");
  const staff = useQuery({
    ...allStaffQuery(session),
    staleTime,
    enabled: canView,
  });
  // A role that lost the permission can still have the list in the cache. And of
  // a list that was cut off nobody can say who is missing.
  const people =
    canView && staff.data?.isComplete ? staff.data.rows : undefined;
  // A person of some outlets sees only the staff of those, and nobody who works
  // in all of them. Until the own profile is there, the page claims no more than
  // that.
  const isScoped = useWorksInAllOutlets(session) !== true;
  /** Undefined when nobody can tell. */
  const of = (role: Role) => people?.filter(({ roleId }) => roleId === role.id);
  return {
    canView,
    isScoped,
    isLoading: canView && isLoading(staff),
    of,
    /** As a list shows them. Undefined when nobody can tell. */
    namesOf: (role: Role) =>
      of(role)?.map((person) =>
        nameOf(intl, person, {
          isSelf: isScoped && person.id === session.staffId,
        }),
      ),
  };
}

/**
 * "Dipakai 1 staf: Rina Wijaya." Undefined when nobody can tell, and also when
 * a person of some outlets sees nobody: staff of other outlets may hold it.
 */
export function describeHolders(
  intl: IntlShape,
  { isScoped, namesOf }: Holders,
  role: Role,
): string | undefined {
  const names = namesOf(role);
  if (!names) return undefined;
  if (names.length === 0) {
    return isScoped ? undefined : intl.formatMessage(nobodyMessage);
  }
  const first = names.slice(0, 3).join(", ");
  return intl.formatMessage(
    isScoped ? sentenceMessages.inScope : sentenceMessages.everywhere,
    {
      count: names.length,
      names:
        names.length > 3
          ? intl.formatMessage(sentenceMessages.firstThree, {
              names: first,
              count: names.length - 3,
            })
          : first,
    },
  );
}

// A deactivated person keeps the role.
function nameOf(
  intl: IntlShape,
  { name, isActive }: Staff,
  { isSelf }: { isSelf: boolean },
): string {
  if (isSelf) return intl.formatMessage(nameMessages.self, { name });
  if (!isActive) return intl.formatMessage(nameMessages.deactivated, { name });
  return name;
}
