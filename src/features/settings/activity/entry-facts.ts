import { defineMessages } from "react-intl";
import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatDateTime } from "../../../lib/format.ts";
import { dataOf } from "./entry-actions.ts";
import { factsOf } from "./entry-fields.ts";
import {
  nounOf,
  recordTitle,
  startUpper,
  type Watched,
  watched,
} from "./entry-records.ts";
import {
  findSubject,
  findSubjectThen,
  lockOf,
  subjectOf,
  valuesOf,
} from "./entry-subject.ts";
import { describeActor, describeWay, valueContext } from "./entry-texts.ts";
import type { EntryContext } from "./entry-values.ts";

const messages = defineMessages({
  changedBy: {
    id: "settings.activity.fact.changedBy",
    defaultMessage: "Diubah oleh",
  },
  loggedBy: {
    id: "settings.activity.fact.loggedBy",
    defaultMessage: "Dicatat oleh",
  },
  way: { id: "settings.activity.fact.way", defaultMessage: "Lewat" },
  time: { id: "settings.activity.fact.time", defaultMessage: "Waktu" },
  action: {
    id: "settings.activity.fact.action",
    defaultMessage: "Kode aktivitas",
  },
});

/** No two of an entry have the same label. */
type EntryFact = { label: string } & Watched<string[]>;

/** All that the entry says besides what it changed. */
export function describeFacts(
  entry: AuditEvent,
  context: EntryContext,
): EntryFact[] {
  const { intl, zone } = context;
  const { action, at, before, after } = entry;
  const subject = describeSubject(entry, context);
  const values = valuesOf(entry);
  const { isPerson } = describeActor(entry, context);
  const lock = lockOf(entry);
  const isUnknown = dataOf(action) === undefined && !lock;
  return [
    ...(subject ? [subject.fact] : []),
    ...factsOf(entry, valueContext(entry, context))
      // Whether the API took the lock over. On the tablet it holds in any case.
      .filter(({ field }) => !lock || field !== "applied")
      .filter(
        ({ field, label, value }) =>
          // The line of the record says it already.
          !subject ||
          (values[field] !== subject.id &&
            label !== subject.fact.label &&
            !(field === "name" && value[0] === subject.fact.value[0])),
      ),
    {
      label: intl.formatMessage(
        before && after ? messages.changedBy : messages.loggedBy,
      ),
      ...watched(context, (watching) => [describeActor(entry, watching).text]),
    },
    ...(isPerson
      ? [
          {
            label: intl.formatMessage(messages.way),
            ...watched(context, (watching) => [describeWay(entry, watching)]),
          },
        ]
      : []),
    {
      label: intl.formatMessage(messages.time),
      value: [formatDateTime(intl, at, { ...zone, hasSeconds: true })],
      isLoading: false,
    },
    ...(isUnknown
      ? [
          {
            label: intl.formatMessage(messages.action),
            value: [action],
            isLoading: false,
          },
        ]
      : []),
  ];
}

/** The record under its own word. Undefined when nobody can name it. */
function describeSubject(entry: AuditEvent, context: EntryContext) {
  const { intl } = context;
  const subject = subjectOf(entry);
  // A sale has the number of its receipt among its fields.
  if (!subject || subject.kind === "sale" || subject.ids.length !== 1) {
    return undefined;
  }
  const { kind } = subject;
  const { value: record, isLoading } = watched(context, ({ lookUp }) =>
    findSubject(subject, lookUp),
  );
  if (record.state === "unknown") return undefined;
  const then = findSubjectThen(subject, context.lookUp);
  return {
    id: subject.ids[0],
    fact: {
      label: startUpper(nounOf(intl, kind, then)),
      value: [recordTitle(intl, kind, record)],
      isLoading,
    },
  };
}
