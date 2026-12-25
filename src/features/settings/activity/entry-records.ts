import { defineMessage, defineMessages, type IntlShape } from "react-intl";

/** What an entry can be about, as a word in a sentence. */
const nouns = defineMessages({
  staff: { id: "settings.activity.noun.staff", defaultMessage: "staf" },
  /** The profile of an invitation, looked up by the id of the invitation. */
  invitee: { id: "settings.activity.noun.invitee", defaultMessage: "staf" },
  role: { id: "settings.activity.noun.role", defaultMessage: "peran" },
  product: { id: "settings.activity.noun.product", defaultMessage: "produk" },
  item: { id: "settings.activity.noun.item", defaultMessage: "item" },
  category: {
    id: "settings.activity.noun.category",
    defaultMessage: "kategori",
  },
  optionGroup: {
    id: "settings.activity.noun.optionGroup",
    defaultMessage: "grup pilihan",
  },
  discount: { id: "settings.activity.noun.discount", defaultMessage: "diskon" },
  sale: { id: "settings.activity.noun.sale", defaultMessage: "penjualan" },
  device: { id: "settings.activity.noun.device", defaultMessage: "tablet" },
  printer: { id: "settings.activity.noun.printer", defaultMessage: "printer" },
  outlet: { id: "settings.activity.noun.outlet", defaultMessage: "outlet" },
  legalEntity: {
    id: "settings.activity.noun.legalEntity",
    defaultMessage: "badan usaha",
  },
  tender: {
    id: "settings.activity.noun.tender",
    defaultMessage: "metode bayar",
  },
});
const ingredientMessage = defineMessage({
  id: "settings.activity.noun.ingredient",
  defaultMessage: "bahan baku",
});
const outletElsewhereMessage = defineMessage({
  id: "settings.activity.record.outletElsewhere",
  defaultMessage: "outlet lain",
});
const messages = defineMessages<{
  named: { noun: string; name: string };
  deleted: { noun: string };
  elsewhere: { noun: string };
}>({
  named: {
    id: "settings.activity.record.named",
    defaultMessage: "{noun} {name}",
  },
  deleted: {
    id: "settings.activity.record.deleted",
    defaultMessage: "{noun} yang sudah dihapus",
  },
  elsewhere: {
    id: "settings.activity.record.elsewhere",
    defaultMessage: "{noun} dari outlet lain",
  },
});

export type RecordKind = keyof typeof nouns;

export type NamedRecord = {
  name: string;
  /** Of a profile that was found through its invitation. */
  id?: string;
  /** Of an item. */
  unit?: string;
  /** An item that is not sold itself. It has a word of its own and no page. */
  isIngredient?: boolean;
  /** Of a profile. "hard" until somebody sets a new PIN. */
  lockState?: string;
};

/** What is known of a record, from the lookup of its id or from the entry. */
export type KnownRecord =
  | ({ state: "found" } & NamedRecord)
  /** As it was when the entry was written. */
  | ({ state: "inEntry" } & NamedRecord)
  | { state: "deleted" }
  /** It belongs to outlets in which the person does not work. */
  | { state: "elsewhere" }
  | { state: "loading" }
  /** The role may not look it up, or it cannot be loaded. */
  | { state: "unknown" };

export type LookUp = (kind: RecordKind, id: string) => KnownRecord;

export type Watched<Value> = { value: Value; isLoading: boolean };

/** Writes something with names, and says whether one is still on its way. */
export function watched<Context extends { lookUp: LookUp }, Value>(
  context: Context,
  write: (context: Context) => Value,
): Watched<Value> {
  let isLoading = false;
  const lookUp: LookUp = (kind, id) => {
    const record = context.lookUp(kind, id);
    if (record.state === "loading") isLoading = true;
    return record;
  };
  const value = write({ ...context, lookUp });
  return { value, isLoading };
}

/** For a value that should be an id. */
export function findRecord(
  lookUp: LookUp,
  kind: RecordKind,
  id: unknown,
): KnownRecord {
  return typeof id === "string" ? lookUp(kind, id) : { state: "unknown" };
}

/** The word for a record, or for all of its kind. */
export function nounOf(
  intl: IntlShape,
  kind: RecordKind,
  record?: KnownRecord,
): string {
  const isIngredient = record && "name" in record && record.isIngredient;
  return intl.formatMessage(isIngredient ? ingredientMessage : nouns[kind]);
}

/** Says which record it is, for the inside of a sentence. Never by its id. */
export function describeRecord(
  intl: IntlShape,
  kind: RecordKind,
  record: KnownRecord,
): { name: string; withNoun: string } {
  const noun = nounOf(intl, kind, record);
  const say = (text: string) => ({ name: text, withNoun: text });
  switch (record.state) {
    case "found":
    case "inEntry":
      return {
        name: record.name,
        withNoun: intl.formatMessage(messages.named, {
          noun,
          name: record.name,
        }),
      };
    case "deleted":
      return say(intl.formatMessage(messages.deleted, { noun }));
    case "elsewhere":
      return say(
        kind === "outlet"
          ? intl.formatMessage(outletElsewhereMessage)
          : intl.formatMessage(messages.elsewhere, { noun }),
      );
    default:
      return say(noun);
  }
}

/** The same outside of a sentence. A name keeps the letters it has. */
export function recordTitle(
  intl: IntlShape,
  kind: RecordKind,
  record: KnownRecord,
): string {
  return "name" in record
    ? record.name
    : startUpper(describeRecord(intl, kind, record).name);
}

export function startUpper(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
