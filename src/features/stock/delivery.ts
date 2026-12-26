import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import { missingItemMessage } from "./item-picker.tsx";
import {
  formatUnitCost,
  isUnitCostTooLarge,
  quantitySchema,
  unitCostOf,
} from "./quantity.ts";
import type { StockItem } from "./stock-queries.ts";
import { noteSchema, optionalText } from "./texts.ts";

const messages = defineMessages({
  referenceTooLong: {
    id: "stock.delivery.referenceTooLong",
    defaultMessage: "Nomor terlalu panjang. Pakai maksimal 100 karakter.",
  },
  noLine: {
    id: "stock.delivery.noLine",
    defaultMessage: "Isi minimal satu barang.",
  },
  noTotal: {
    id: "stock.delivery.noTotal",
    defaultMessage: "Isi total harga. Tulis 0 kalau gratis.",
  },
  unitCostTooLarge: {
    id: "stock.delivery.unitCostTooLarge",
    defaultMessage:
      "Harga per satuan terlalu besar. Periksa jumlah dan totalnya.",
  },
});

/** One item of a delivery, as the fields hold it. */
export type DeliveryLine = {
  /** Stays with the line when one above it goes. */
  key: string;
  item: StockItem | null;
  /** What is typed in the field of the item and not chosen. */
  itemText: string;
  quantity: string;
  /** What the invoice says for the whole line, in rupiah. */
  total: number | null;
};

export type DeliveryValues = {
  outletId: string;
  reference: string;
  note: string;
  lines: DeliveryLine[];
};

/** As many as the API takes. */
export const maxLines = 200;

export function newLine(): DeliveryLine {
  return {
    key: crypto.randomUUID(),
    item: null,
    itemText: "",
    quantity: "",
    total: null,
  };
}

function isEmpty({ item, itemText, quantity, total }: DeliveryLine): boolean {
  return (
    item === null && `${itemText}${quantity}`.trim() === "" && total === null
  );
}

/** Whether nothing is typed that could get lost. */
export function isBlank({ reference, note, lines }: DeliveryValues): boolean {
  return `${reference}${note}`.trim() === "" && lines.every(isEmpty);
}

function filledLineSchema(intl: IntlShape) {
  return v.pipe(
    v.object({
      item: v.object(
        { id: v.string() },
        intl.formatMessage(missingItemMessage),
      ),
      quantity: quantitySchema(intl),
      total: v.number(intl.formatMessage(messages.noTotal)),
    }),
    v.forward(
      v.check(
        ({ quantity, total }) =>
          !isUnitCostTooLarge(unitCostOf(total, quantity)),
        intl.formatMessage(messages.unitCostTooLarge),
      ),
      ["total"],
    ),
    v.transform(({ item, quantity, total }) => ({
      itemId: item.id,
      quantity,
      unitCostAmount: unitCostOf(total, quantity),
    })),
  );
}

/** How many lines have something in them and cannot be saved yet. */
export function countUnfinished(
  intl: IntlShape,
  lines: DeliveryLine[],
): number {
  const schema = filledLineSchema(intl);
  return lines.filter((line) => !isEmpty(line) && !v.is(schema, line)).length;
}

/**
 * Turns the fields into what the API takes. An empty line stays as null, so
 * that an error finds the line it is about.
 */
export function deliverySchema(intl: IntlShape) {
  return v.object({
    outletId: v.string(),
    reference: optionalText(100, intl.formatMessage(messages.referenceTooLong)),
    note: noteSchema(intl),
    lines: v.pipe(
      v.array(v.custom<DeliveryLine>(() => true)),
      v.forward(
        v.check(
          (lines) => !lines.every(isEmpty),
          intl.formatMessage(messages.noLine),
        ),
        [0, "item"],
      ),
      v.transform((lines): unknown[] =>
        lines.map((line) => (isEmpty(line) ? null : line)),
      ),
      v.array(v.nullable(filledLineSchema(intl))),
    ),
  });
}

/** "Rp 18 / ml", as soon as the line has all that it takes. */
export function describeUnitCost(
  intl: IntlShape,
  { item, quantity, total }: DeliveryLine,
): string | undefined {
  const read = v.safeParse(quantitySchema(intl), quantity);
  if (!item || total === null || !read.success) return undefined;
  return formatUnitCost(intl, unitCostOf(total, read.output), item.secondary);
}
