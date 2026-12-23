import type {
  Outlet,
  Tender,
} from "../../lib/api/generated/model/index.valibot.ts";

/** What the person has changed in the list of an outlet and not saved. */
export type Draft = {
  outlet: Outlet;
  /** The saved list that was changed. */
  base: string[];
  ids: string[];
};

export const toId = ({ id }: { id: string }) => id;

/**
 * The list to show and to save. The API replaces the whole list, so what
 * somebody else has added to it since goes along: this person never took it
 * out.
 */
export function withLaterOnes(
  { base, ids }: Pick<Draft, "base" | "ids">,
  saved: string[],
): string[] {
  const isLater = (id: string) => !base.includes(id) && !ids.includes(id);
  return [...ids, ...saved.filter(isLater)];
}

/**
 * What the card of an outlet shows. A method that is off is in no outlet,
 * whatever an older answer or the draft says.
 */
export function toSelection(
  saved: Tender[],
  tenders: Tender[],
  draft: Draft | undefined,
) {
  // The list of the business counts, because it has the ones that are off.
  const known = new Map(
    [...saved, ...tenders].map((tender) => [tender.id, tender]),
  );
  const find = (ids: string[]) => ids.flatMap((id) => known.get(id) ?? []);
  const isOn = ({ isActive }: Tender) => isActive;
  const savedIds = find(saved.map(toId)).filter(isOn).map(toId);
  const accepted = draft ? withLaterOnes(draft, savedIds) : savedIds;
  return {
    savedIds,
    /** In the order of the till. */
    accepted: find(accepted).filter(isOn),
    /** In the order of the business. */
    others: tenders.filter(({ id, isActive }) => {
      return isActive && !accepted.includes(id);
    }),
    /** Chosen by the person, and turned off by somebody since. */
    dropped: find(draft?.ids ?? []).filter((tender) => !isOn(tender)),
  };
}

export function isSameList(one: string[], other: string[]): boolean {
  return (
    one.length === other.length && one.every((id, index) => id === other[index])
  );
}

/** Whether what stands in both lists stands in another order. */
export function isReordered(before: string[], after: string[]): boolean {
  return !isSameList(
    before.filter((id) => after.includes(id)),
    after.filter((id) => before.includes(id)),
  );
}

/** The list after the row at `index` went one place up or down. */
export function moved(ids: string[], index: number, step: -1 | 1): string[] {
  const next = [...ids];
  [next[index], next[index + step]] = [ids[index + step], ids[index]];
  return next;
}
