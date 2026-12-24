import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";

/**
 * The outlet that a card is about: the one of the address, or the first active
 * one by name. An archived one is no choice, because it takes no changes. One
 * that was archived with changes in its form stays until somebody drops them.
 */
export function useChosenOutlet(
  session: Session,
  outletId: string | undefined,
  /** The one whose changes are not saved yet. */
  changed: Outlet | undefined,
) {
  const outletList = useQuery({
    ...outletsQuery(session),
    // The list has another key as soon as the session names other outlets. What
    // is typed for one of them stays while it is read.
    placeholderData: keepPreviousData,
  });
  const outlets = outletList.data?.filter(
    ({ id, isActive }) => isActive || id === changed?.id,
  );
  // Another one that comes first by name does not take the place of changes.
  const chosenId = outletId ?? changed?.id;
  const outlet = outlets?.find(({ id }) => id === chosenId) ?? outlets?.[0];
  const isLost = outletList.data?.every(({ id }) => id !== changed?.id);
  return {
    outletList,
    outlets,
    outlet,
    /** The changed one, once the person no longer works in it. */
    lostOutlet: isLost ? changed : undefined,
  };
}
