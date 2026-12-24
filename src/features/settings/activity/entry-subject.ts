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
  /** The one that the entry holds itself, as it was then. */
  ownName?: string;
  /** Whether nothing but the `entityId` says which record it is. */
  isGuess: boolean;
};

type Lock = "hard_lock" | "timed_lock";

/** What a tablet reported about the PIN of a person. */
export function lockOf({ entityType, after }: AuditEvent): Lock | undefined {
  if (entityType !== "staff") return undefined;
  const event = after?.event;
  return event === "hard_lock" || event === "timed_lock" ? event : undefined;
}

/** Undefined when there is nothing to name. */
export function subjectOf(entry: AuditEvent): EntrySubject | undefined {
  const { action, entityId } = entry;
  const data = dataOf(action);
  const subject: Subject | undefined = lockOf(entry)
    ? { kind: "staff" }
    : data && dataGroups[data].subject;
  if (!subject) return undefined;
  const { kind, idField, hasNoOtherId } = subject;
  const values = valuesOf(entry);
  if (!idField) {
    const name = values[kind === "sale" ? "receiptNumber" : "name"];
    const ownName = typeof name === "string" ? name : undefined;
    return { kind, ids: [entityId], ownName, isGuess: false };
  }
  const found =
    idField === "lines"
      ? linesOf(entry).map(({ itemId }) => itemId)
      : [values[idField]];
  const ids = [...new Set(found.filter((id) => typeof id === "string"))];
  return ids.length === 0 && hasNoOtherId
    ? { kind, ids: [entityId], isGuess: true }
    : { kind, ids, isGuess: false };
}

/** Looks up the record, or the first of several. */
export function findSubject(
  { kind, ids, isGuess }: EntrySubject,
  lookUp: LookUp,
): KnownRecord {
  const record = findRecord(lookUp, kind, ids[0]);
  return isGuess && record.state !== "found" && record.state !== "loading"
    ? { state: "unknown" }
    : record;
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
