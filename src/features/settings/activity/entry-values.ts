import {
  defineMessage,
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import { formatDecimal } from "../../../lib/decimal.ts";
import {
  formatDate,
  formatDateTime,
  formatRupiah,
} from "../../../lib/format.ts";
import { zoneLabels } from "../../../lib/outlets.ts";
import {
  findRecord,
  type LookUp,
  type RecordKind,
  recordTitle,
} from "./entry-records.ts";

const messages = defineMessages({
  yes: { id: "settings.activity.value.yes", defaultMessage: "Ya" },
  no: { id: "settings.activity.value.no", defaultMessage: "Tidak" },
  empty: { id: "settings.activity.value.empty", defaultMessage: "Kosong" },
  hidden: {
    id: "settings.activity.value.hidden",
    defaultMessage: "Tidak ditampilkan",
  },
});
const differenceMessage = defineMessage<{ quantity: string }>({
  id: "settings.activity.value.difference",
  defaultMessage: "selisih\u00a0{quantity}",
});
const optionOffMessage = defineMessage({
  id: "settings.activity.value.optionOff",
  defaultMessage: "nonaktif",
});

/** What it takes to write about an entry. */
export type EntryContext = {
  intl: IntlShape;
  lookUp: LookUp;
  /** The clock by which times are told. */
  zone: { timeZone: string; hasZoneLabel: boolean };
};

export type ValueContext = EntryContext & {
  /** The item whose unit the quantities of the entry have. */
  itemId: string | undefined;
};

/**
 * Writes a value of the API. Gives a text for each part of a list, and
 * undefined for a value that it cannot read, which a newer API may send.
 */
export type Format = (
  value: unknown,
  context: ValueContext,
) => string | string[] | undefined;

export const money: Format = (value, { intl }) =>
  typeof value === "number" ? formatRupiah(intl, value) : undefined;

export const percent: Format = (value, { intl }) =>
  isDecimal(value) ? `${formatDecimal(intl, value)}%` : undefined;

export const quantity: Format = (value, context) =>
  formatQuantity(value, context);

export const change: Format = (value, context) =>
  formatQuantity(value, context, { hasSign: true });

function formatQuantity(
  value: unknown,
  { intl, lookUp, itemId }: ValueContext,
  options?: { hasSign: boolean },
) {
  const digits = typeof value === "number" ? String(value) : value;
  if (!isDecimal(digits)) return undefined;
  const item = findRecord(lookUp, "item", itemId);
  const unit = item.state === "found" ? item.unit : undefined;
  return formatDecimal(intl, digits, options) + (unit ? `\u00a0${unit}` : "");
}

export const moment: Format = (value, { intl, zone }) =>
  isDate(value) ? formatDateTime(intl, value, zone) : undefined;

export const day: Format = (value, { intl }) =>
  isDate(value) ? formatDate(intl, value) : undefined;

export const zoneName: Format = (value) =>
  typeof value === "string" ? readOwn(zoneLabels, value) : undefined;

/** For the words that the API has for a choice. */
export function choice(names: Record<string, MessageDescriptor>): Format {
  return (value, { intl }) => {
    const name = readOwn(names, String(value));
    return name && intl.formatMessage(name);
  };
}

export function recordOf(kind: RecordKind): Format {
  return (value, context) => titleOf(kind, value, context);
}

export function recordsOf(kind: RecordKind): Format {
  return (value, context) => {
    if (!Array.isArray(value)) return undefined;
    const titles = value.map(
      (id) => titleOf(kind, id, context) ?? hidden(context.intl),
    );
    // Those of other outlets have no name to tell them apart.
    return [...new Set(titles)];
  };
}

/** The lines of a delivery, a count, a recipe, a sale, a refund or a payment. */
export function lines(value: unknown, context: ValueContext) {
  if (!Array.isArray(value)) return undefined;
  return value.map((line) => describeLine(line, context));
}

function describeLine(line: unknown, context: ValueContext): string {
  const { intl } = context;
  const fields = isFields(line) ? line : {};
  const id = fields.itemId ?? fields.ingredientId;
  const itemId = typeof id === "string" ? id : undefined;
  const ownName = fields.itemName ?? fields.name;
  const name =
    typeof ownName === "string" ? ownName : titleOf("item", id, context);
  const { priceDelta, ingredientDeltas } = fields;
  const difference = change(fields.difference, { ...context, itemId });
  return [
    name ?? hidden(intl),
    formatQuantity(fields.countedQuantity ?? fields.quantity, {
      ...context,
      itemId,
    }),
    typeof difference === "string"
      ? intl.formatMessage(differenceMessage, { quantity: difference })
      : undefined,
    money(fields.amount ?? fields.totalAmount, context),
    typeof priceDelta === "number" && priceDelta !== 0
      ? formatRupiah(intl, priceDelta, { hasSign: true })
      : undefined,
    fields.isActive === false
      ? intl.formatMessage(optionOffMessage)
      : undefined,
    ...(lines(ingredientDeltas, context) ?? []),
  ]
    .filter((text) => text !== undefined)
    .join(" · ");
}

function titleOf(
  kind: RecordKind,
  id: unknown,
  { intl, lookUp }: ValueContext,
) {
  const record = findRecord(lookUp, kind, id);
  return record.state === "unknown"
    ? undefined
    : recordTitle(intl, kind, record);
}

/** A value as it is, unless it holds an id or has parts of its own. */
export const plain: Format = (value, { intl }) => {
  switch (typeof value) {
    case "boolean":
      return intl.formatMessage(value ? messages.yes : messages.no);
    case "number":
      return intl.formatNumber(value);
    case "string":
      return idPattern.test(value) ? undefined : value;
    default:
      return undefined;
  }
};

const idPattern = /[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/i;

/** Stands for a value that nobody could read, or that nobody should. */
export function hidden(intl: IntlShape): string {
  return intl.formatMessage(messages.hidden);
}

export function empty(intl: IntlShape): string {
  return intl.formatMessage(messages.empty);
}

export function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDecimal(value: unknown): value is string {
  return typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value);
}

function isDate(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

/** An entry of a newer API can have any name, also one that every object has. */
export function readOwn<Value>(
  table: Record<string, Value>,
  name: string,
): Value | undefined {
  return Object.hasOwn(table, name) ? table[name] : undefined;
}
