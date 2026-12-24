import { useQuery } from "@tanstack/react-query";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";

/**
 * The outlet that a card is about: the one of the address, or the first active
 * one by name. An archived one is no choice, because it takes no changes.
 */
export function useChosenOutlet(
  session: Session,
  outletId: string | undefined,
) {
  const outletList = useQuery(outletsQuery(session));
  const outlets = outletList.data?.filter(({ isActive }) => isActive);
  const outlet = outlets?.find(({ id }) => id === outletId) ?? outlets?.[0];
  return { outletList, outlets, outlet };
}
