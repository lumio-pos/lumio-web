import {
  defineMessage,
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { dataGroups, dataOf } from "./entry-actions.ts";
import {
  type Change,
  changesOf,
  describeValue,
  fieldLabel,
  fieldWord,
  isKnownField,
} from "./entry-fields.ts";
import {
  describeRecord,
  findRecord,
  type KnownRecord,
  type LookUp,
  nounOf,
  recordTitle,
  startUpper,
} from "./entry-records.ts";
import {
  findSubjectThen,
  linesOf,
  lockOf,
  subjectOf,
  valuesOf,
} from "./entry-subject.ts";
import {
  type EntryContext,
  hidden,
  isEmpty,
  readOwn,
  type ValueContext,
} from "./entry-values.ts";

const messages = defineMessages({
  unknownAction: {
    id: "settings.activity.unknownAction",
    defaultMessage: "mengubah data",
  },
  someone: {
    id: "settings.activity.actor.someone",
    defaultMessage: "Seorang staf",
  },
  backOffice: {
    id: "settings.activity.via.backOffice",
    defaultMessage: "Back office",
  },
  pinNotLogged: {
    id: "settings.activity.detail.pinNotLogged",
    defaultMessage: "Angka PIN tidak dicatat",
  },
  everyOutlet: {
    id: "settings.activity.detail.everyOutlet",
    defaultMessage: "semua outlet",
  },
});

const templates = defineMessages<{
  sentence: { actor: string; activity: string };
  changing: { word: string; name: string };
  andOtherItems: { name: string; count: number };
  items: { count: number };
  nameGone: { noun: string };
  place: { role: string; outlets: string };
  figure: { label: string; value: string };
  fromTo: { before: string; after: string };
  labelled: { label: string; change: string };
  andOtherChanges: { change: string; count: number };
  changed: { label: string };
}>({
  sentence: {
    id: "settings.activity.sentence",
    defaultMessage: "{actor} {activity}",
  },
  changing: {
    id: "settings.activity.changing",
    defaultMessage: "mengubah {word} {name}",
  },
  andOtherItems: {
    id: "settings.activity.andOtherItems",
    defaultMessage: "{name} dan {count, number} item lain",
  },
  items: {
    id: "settings.activity.items",
    defaultMessage: "{count, number} item",
  },
  nameGone: {
    id: "settings.activity.detail.nameGone",
    defaultMessage: "Nama {noun} tidak ditemukan lagi",
  },
  place: {
    id: "settings.activity.detail.place",
    defaultMessage: "{role} di {outlets}",
  },
  figure: {
    id: "settings.activity.detail.figure",
    defaultMessage: "{label} {value}",
  },
  fromTo: {
    id: "settings.activity.detail.fromTo",
    defaultMessage: "{before} menjadi {after}",
  },
  labelled: {
    id: "settings.activity.detail.labelled",
    defaultMessage: "{label}: {change}",
  },
  andOtherChanges: {
    id: "settings.activity.detail.andOtherChanges",
    defaultMessage: "{change}, dan {count, number} perubahan lainnya",
  },
  changed: {
    id: "settings.activity.title.changed",
    defaultMessage: "{label} diubah",
  },
});

/** For an action whose text says too much without a name. */
const titles: Record<string, MessageDescriptor> = defineMessages({
  "staff.reactivate": {
    id: "settings.activity.title.staff.reactivate",
    defaultMessage: "Mengaktifkan lagi",
  },
  "staff.pin_set": {
    id: "settings.activity.title.staff.pin_set",
    defaultMessage: "Mengatur PIN",
  },
  "staff.lock": {
    id: "settings.activity.lock.title",
    defaultMessage: "PIN staf terkunci",
  },
  "stock_receipt.create": {
    id: "settings.activity.title.stock_receipt.create",
    defaultMessage: "Mencatat barang masuk",
  },
});

const ignoredLockTitle = defineMessage({
  id: "settings.activity.lock.ignored.title",
  defaultMessage: "PIN staf salah 10 kali",
});
const lockSentence = defineMessage<{ name: string; device: string }>({
  id: "settings.activity.lock.sentence",
  defaultMessage: "PIN {name} terkunci di {device}",
});
const ignoredLockSentence = defineMessage<{ name: string; device: string }>({
  id: "settings.activity.lock.ignored.sentence",
  defaultMessage: "PIN {name} salah 10 kali di {device}",
});
const lockDetails = defineMessages({
  hard_lock: {
    id: "settings.activity.lock.hard.detail",
    defaultMessage: "10 kali salah PIN",
  },
  timed_lock: {
    id: "settings.activity.lock.timed.detail",
    defaultMessage: "5 kali salah PIN",
  },
  ignored_lock: {
    id: "settings.activity.lock.ignored.detail",
    defaultMessage: "Tidak ada yang berubah",
  },
});

/** The figures under the sentence of an action that made something. */
const figures: Record<string, string[]> = {
  "item.create": ["price"],
  "discount.create": ["percent", "amount"],
  "stock_adjustment.create": ["quantityDelta"],
  "waste_entry.create": ["quantity"],
  "sale.create": ["totalAmount"],
  "refund.create": ["totalAmount"],
  "shift.open": ["openingFloat"],
  "shift.close": ["countedCash"],
  "shift.force_close": ["countedCash"],
  "cash_movement.create": ["kind", "amount"],
  "expense.create": ["kind", "amount"],
  "expense.delete": ["kind", "amount"],
  "tenant.create": ["name"],
  "device.enrol": ["deviceLetter"],
  "device.reenrol": ["deviceLetter"],
};
/** Of a cost that the person may not read, in place of its kind and amount. */
const hiddenCostFigures = ["outletId", "businessDate", "isCostHidden"];
/** Those that say too little without their label. */
const labelledFigures = ["openingFloat", "countedCash", "deviceLetter"];

/** What an action does, for the filter and for the details of an entry. */
export function actionTitle(
  intl: IntlShape,
  action: string,
  record?: KnownRecord,
): string {
  const title = readOwn(titles, action);
  if (title) return intl.formatMessage(title);
  const data = dataOf(action);
  if (!data) return startUpper(intl.formatMessage(messages.unknownAction));
  const { subject, actions } = dataGroups[data];
  const noun = subject ? nounOf(intl, subject.kind, record) : "";
  const outlet = nounOf(intl, "outlet");
  return startUpper(
    intl.formatMessage(actions[action], { subject: noun, name: noun, outlet }),
  );
}

/** What happened in an entry, without a name. */
export function entryTitle(
  entry: AuditEvent,
  changes: Change[],
  context: EntryContext,
): string {
  const { intl, lookUp } = context;
  if (lockOf(entry) === "ignored_lock") {
    return intl.formatMessage(ignoredLockTitle);
  }
  const subject = subjectOf(entry);
  const [field, ...others] = new Set(changes.map((change) => change.field));
  const isOneField = field && others.length === 0 && isKnownField(field);
  if (isUpdate(entry) && isOneField && subject) {
    const label = fieldLabel(intl, field);
    return intl.formatMessage(templates.changed, { label });
  }
  // Only the word of an item depends on which one it is.
  const isOneItem = valueContext(entry, context).itemId !== undefined;
  const item =
    subject && isOneItem ? findSubjectThen(subject, lookUp) : undefined;
  return actionTitle(intl, entry.action, item);
}

export type Actor = {
  text: string;
  isPerson: boolean;
  /** Of a person who was found. */
  name?: string;
};

/** The person who acted, or the tablet that did it alone. */
export function describeActor(
  { actorStaffId, actorDeviceId }: AuditEvent,
  { intl, lookUp }: EntryContext,
): Actor {
  if (!actorStaffId && actorDeviceId) {
    const device = lookUp("device", actorDeviceId);
    const { withNoun } = describeRecord(intl, "device", device);
    return { text: startUpper(withNoun), isPerson: false };
  }
  const person = findRecord(lookUp, "staff", actorStaffId);
  return {
    text:
      person.state === "unknown"
        ? intl.formatMessage(messages.someone)
        : recordTitle(intl, "staff", person),
    isPerson: true,
    name: person.state === "found" ? person.name : undefined,
  };
}

/** Where the person did it: at a tablet, or in the back office. */
export function describeWay(
  { actorDeviceId }: AuditEvent,
  { intl, lookUp }: EntryContext,
): string {
  if (!actorDeviceId) return intl.formatMessage(messages.backOffice);
  const device = lookUp("device", actorDeviceId);
  // The column has room for the outlet only.
  const kind = device.state === "elsewhere" ? "outlet" : "device";
  return recordTitle(intl, kind, device);
}

type EntryTexts = { sentence: string; detail: string | undefined };

/** Who did what, and the figures of it. */
export function describeEntry(
  entry: AuditEvent,
  context: EntryContext,
): EntryTexts {
  const { intl } = context;
  const lock = lockOf(entry);
  if (lock) {
    return {
      sentence: intl.formatMessage(
        lock === "ignored_lock" ? ignoredLockSentence : lockSentence,
        namesOfLock(entry, context),
      ),
      detail: intl.formatMessage(lockDetails[lock]),
    };
  }
  const values = valueContext(entry, context);
  const main = isUpdate(entry) ? mainChange(entry, values) : undefined;
  return {
    sentence: intl.formatMessage(templates.sentence, {
      actor: describeActor(entry, context).text,
      activity: describeActivity(entry, main?.change, context),
    }),
    detail: describeDetail(entry, main, values),
  };
}

/** Whose PIN it is, and on which tablet, for the inside of a sentence. */
export function namesOfLock(
  { entityId, actorDeviceId }: AuditEvent,
  { intl, lookUp }: EntryContext,
): { name: string; device: string } {
  const person = lookUp("staff", entityId);
  const device = findRecord(lookUp, "device", actorDeviceId);
  return {
    name: describeRecord(intl, "staff", person).name,
    device: describeRecord(intl, "device", device).withNoun,
  };
}

function describeActivity(
  entry: AuditEvent,
  change: Change | undefined,
  { intl, lookUp }: EntryContext,
): string {
  const data = dataOf(entry.action);
  if (!data) return intl.formatMessage(messages.unknownAction);
  const { name, withNoun } = nameSubject(entry, intl, lookUp);
  const word = change && wordOf(intl, entry, change);
  if (word) return intl.formatMessage(templates.changing, { word, name });
  const outlet = findRecord(lookUp, "outlet", valuesOf(entry).outletId);
  return intl.formatMessage(dataGroups[data].actions[entry.action], {
    subject: withNoun,
    name,
    outlet: describeRecord(intl, "outlet", outlet).name,
  });
}

function nameSubject(entry: AuditEvent, intl: IntlShape, lookUp: LookUp) {
  const subject = subjectOf(entry);
  // The sentence of such an action has no place for a name.
  if (!subject) return { name: "", withNoun: "" };
  const { kind, ids } = subject;
  const record = findSubjectThen(subject, lookUp);
  const texts = describeRecord(intl, kind, record);
  if (ids.length < 2) return texts;
  const items =
    record.state === "found"
      ? intl.formatMessage(templates.andOtherItems, {
          name: record.name,
          count: ids.length - 1,
        })
      : intl.formatMessage(templates.items, { count: ids.length });
  return { name: items, withNoun: items };
}

/** What changed, for "mengubah harga Es Kopi Susu". */
function wordOf(intl: IntlShape, entry: AuditEvent, { field }: Change) {
  return subjectOf(entry) && fieldWord(intl, field);
}

type MainChange = { change: Change; others: number };

/** The first change that a text can tell, and how many there are besides. */
function mainChange(
  entry: AuditEvent,
  context: ValueContext,
): MainChange | undefined {
  const changes = changesOf(entry, context);
  if (changes.length === 0) return undefined;
  const change = changes.find((each) => tellChange(context.intl, each));
  return { change: change ?? changes[0], others: changes.length - 1 };
}

function tellChange(
  intl: IntlShape,
  { before, after }: Change,
): string | undefined {
  const from = tellTexts(intl, before.value);
  const to = tellTexts(intl, after.value);
  if (!from || !to || from === to) return undefined;
  return intl.formatMessage(templates.fromTo, { before: from, after: to });
}

/** Undefined when a part of the value could not be read. */
function tellTexts(intl: IntlShape, texts: string[]): string | undefined {
  return texts.includes(hidden(intl)) ? undefined : intl.formatList(texts);
}

function describeDetail(
  entry: AuditEvent,
  main: MainChange | undefined,
  context: ValueContext,
): string | undefined {
  const { intl, lookUp } = context;
  const subject = subjectOf(entry);
  if (subject && findSubjectThen(subject, lookUp).state === "deleted") {
    const noun = nounOf(intl, subject.kind);
    return intl.formatMessage(templates.nameGone, { noun });
  }
  if (!main) return describeFigures(entry, context);
  const { change, others } = main;
  const text = tellChange(intl, change);
  if (!text) return undefined;
  // One permission of many has the same word as the others.
  const isNamed = wordOf(intl, entry, change) && change.field !== "permissions";
  const told = isNamed
    ? text
    : intl.formatMessage(templates.labelled, {
        label: change.label,
        change: text,
      });
  return others === 0
    ? told
    : intl.formatMessage(templates.andOtherChanges, {
        change: told,
        count: others,
      });
}

function describeFigures(
  entry: AuditEvent,
  context: ValueContext,
): string | undefined {
  const { intl } = context;
  const values = valuesOf(entry);
  const tell = (field: string, value = values[field]) =>
    isEmpty(value)
      ? undefined
      : tellTexts(intl, describeValue(field, value, context).value);
  switch (entry.action) {
    case "staff.pin_set":
      return intl.formatMessage(messages.pinNotLogged);
    case "staff.create": {
      const role = tell("roleId");
      const outlets = values.hasAllOutlets
        ? intl.formatMessage(messages.everyOutlet)
        : tell("outletIds");
      return role && outlets
        ? intl.formatMessage(templates.place, { role, outlets })
        : undefined;
    }
    case "stock_receipt.create":
    case "stock_count.create": {
      const [line, ...others] = linesOf(entry);
      return line && others.length === 0
        ? tell("quantity", line.countedQuantity ?? line.quantity)
        : undefined;
    }
    default: {
      const fields =
        values.isCostHidden === true
          ? hiddenCostFigures
          : (readOwn(figures, entry.action) ?? []);
      const texts = fields.flatMap((field) => {
        const value = tell(field);
        if (!value) return [];
        const label = fieldLabel(intl, field);
        return labelledFigures.includes(field)
          ? intl.formatMessage(templates.figure, { label, value })
          : value;
      });
      return texts.length > 0 ? texts.join(" · ") : undefined;
    }
  }
}

function isUpdate({ action }: AuditEvent): boolean {
  return /\.(update|replace)$/.test(action);
}

/** With the item whose unit the quantities have. */
export function valueContext(
  entry: AuditEvent,
  context: EntryContext,
): ValueContext {
  const { kind, ids = [] } = subjectOf(entry) ?? {};
  const isItem = (kind === "item" || kind === "product") && ids.length === 1;
  return { ...context, itemId: isItem ? ids[0] : undefined };
}
