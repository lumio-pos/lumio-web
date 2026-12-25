import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { dataGroups, dataOf, type Subject } from "./entry-actions.ts";
import {
  findRecord,
  type KnownRecord,
  type LookUp,
  type RecordKind,
} from "./entry-records.ts";
import { isFields } from "./entry-values.ts";

/** The record that an entry is about, or the items of a delivery or a count. */
export type EntrySubject = {
  kind: RecordKind;
  ids: string[];
  /** What the entry itself holds of it. Left out without a name. */
  own?: Extract<KnownRecord, { state: "inEntry" }>;
  /** Whether nothing but the `entityId` says which record it is. */
  isGuess: boolean;
};

/** An ignored one is a lock for good that did not lock the profile. */
export type Lock = "hard_lock" | "timed_lock" | "ignored_lock";

/** What a tablet reported about the PIN of a person. */
export function lockOf({ entityType, after }: AuditEvent): Lock | undefined {
  if (entityType !== "staff") return undefined;
  const event = after?.event;
  if (event === "hard_lock" && after?.applied === false) return "ignored_lock";
  return event === "hard_lock" || event === "timed_lock" ? event : undefined;
}

/** Undefined when there is nothing to name. */
export function subjectOf(entry: AuditEvent): EntrySubject | undefined {
  const { action, entityId } = entry;
  const data = dataOf(action);
  const subject: Subject | undefined = data && dataGroups[data].subject;
  if (!subject) return undefined;
  const { kind, idField, hasNoOtherId } = subject;
  const values = valuesOf(entry);
  if (!idField) {
    const name = values[kind === "sale" ? "receiptNumber" : "name"];
    const { isIngredient } = values;
    const own: EntrySubject["own"] =
      typeof name === "string"
        ? {
            state: "inEntry",
            name,
            isIngredient:
              typeof isIngredient === "boolean" ? isIngredient : undefined,
          }
        : undefined;
    return { kind, ids: [entityId], own, isGuess: false };
  }
  const found =
    idField === "lines"
      ? linesOf(entry).map(({ itemId }) => itemId)
      : [values[idField]];
  const ids = [...new Set(found.filter((id) => typeof id === "string"))];
  // Such an entry holds the status alone. Its invitation says whom it was for.
  if (action === "invitation.cancel" && ids.length === 0) {
    return { kind: "invitee", ids: [entityId], isGuess: false };
  }
  return ids.length === 0 && hasNoOtherId
    ? { kind, ids: [entityId], isGuess: true }
    : { kind, ids, isGuess: false };
}

/**
 * Looks up the record, or the first of several. What the entry holds of it
 * stands in for one that is not there, or not yet.
 */
export function findSubject(
  { kind, ids, own, isGuess }: EntrySubject,
  lookUp: LookUp,
): KnownRecord {
  const record = findRecord(lookUp, kind, ids[0]);
  if (record.state === "found") return record;
  if (own) return own;
  return isGuess && record.state !== "loading" ? { state: "unknown" } : record;
}

/**
 * The record as it was then, if the entry holds its name. That spares a request
 * for each row, unless the entry leaves open whether an item is an ingredient.
 */
export function findSubjectThen(
  subject: EntrySubject,
  lookUp: LookUp,
): KnownRecord {
  const { kind, ids, own } = subject;
  if (!own) return findSubject(subject, lookUp);
  if (kind !== "product" || own.isIngredient !== undefined) return own;
  const record = lookUp(kind, ids[0]);
  return record.state === "found"
    ? { ...own, isIngredient: record.isIngredient }
    : own;
}

/** The fields as they are now, or as they were when nothing is left of them. */
export function valuesOf({
  before,
  after,
}: AuditEvent): Record<string, unknown> {
  return { ...before, ...after };
}

export function linesOf(entry: AuditEvent): Record<string, unknown>[] {
  const { lines } = valuesOf(entry);
  return Array.isArray(lines) ? lines.filter(isFields) : [];
}
