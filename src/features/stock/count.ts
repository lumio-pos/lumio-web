import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type {
  Item,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  differenceOf,
  optionalQuantitySchema,
  parseQuantity,
  stockValue,
} from "./quantity.ts";
import { optionalText } from "./texts.ts";

const messages = defineMessages({
  nameTooLong: {
    id: "stock.count.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 100 karakter.",
  },
  noLine: {
    id: "stock.count.noLine",
    defaultMessage: "Isi jumlah minimal satu item.",
  },
  tooManyLines: {
    id: "stock.count.tooManyLines",
    defaultMessage:
      "Satu opname maksimal 500 item. Terapkan ini dulu, lalu hitung sisanya di opname baru.",
  },
});

/** What is typed, by the id of its item. */
type Counted = Record<string, string | undefined>;

export type CountValues = {
  outletId: string;
  name: string;
  counted: Counted;
};

/** An item to count, with what is recorded of it. */
export type CountLine = Pick<
  StockLevel,
  "itemId" | "itemName" | "unit" | "onHand" | "unitCostAmount"
>;

/** As many as the API takes. */
export const maxLines = 500;
const { compare } = new Intl.Collator("id");

/**
 * All that can be counted in an outlet, the ingredients first and each kind by
 * name: what it has a stock of, and what never came in. An item whose stock is
 * not tracked is left out, because the API refuses the whole count for it. One
 * that somebody has typed in stays for as long as the catalogue has it. A role
 * that may not see the catalogue has only the lines of the outlet.
 */
export function toCountLines(
  levels: StockLevel[],
  items: Item[],
  typedIds: string[],
): CountLine[] {
  const typed = new Set(typedIds);
  const inStock = new Set(levels.map(({ itemId }) => itemId));
  const idsOf = (fits: (item: Item) => boolean) =>
    new Set(items.filter(fits).map(({ id }) => id));
  const untracked = idsOf(({ isStocked }) => !isStocked);
  const ingredients = idsOf(({ isIngredient }) => isIngredient);
  const neverCameIn = items
    .filter(
      ({ id, isActive }) => !inStock.has(id) && (isActive || typed.has(id)),
    )
    .map(({ id, name, unit, costAmount }) => ({
      itemId: id,
      itemName: name,
      unit,
      onHand: "0",
      unitCostAmount: costAmount,
    }));
  const rank = ({ itemId }: CountLine) => (ingredients.has(itemId) ? 0 : 1);
  return [...levels, ...neverCameIn]
    .filter(({ itemId }) => !untracked.has(itemId) || typed.has(itemId))
    .sort((a, b) => rank(a) - rank(b) || compare(a.itemName, b.itemName));
}

/** Whether nothing is typed that could get lost. */
export function isBlank({ name, counted }: CountValues): boolean {
  return [name, ...Object.values(counted)].every((text) => !text?.trim());
}

/** How many lines have a number, and what the count changes in rupiah. */
export function sumUp(lines: CountLine[], counted: Counted) {
  const filled = lines.filter(({ itemId }) => counted[itemId]?.trim());
  const differences = filled.flatMap((line) => {
    const quantity = parseQuantity(counted[line.itemId] ?? "");
    return quantity === undefined
      ? []
      : [{ ...line, onHand: differenceOf(quantity, line.onHand) }];
  });
  return { filled: filled.length, cost: stockValue(differences) };
}

/**
 * Turns the fields into what the API takes: the lines with a number. An empty
 * one is not sent, so its item does not change.
 */
export function countSchema(intl: IntlShape, lines: CountLine[]) {
  const quantity = v.optional(optionalQuantitySchema(intl), "");
  const itemIds = lines.map(({ itemId }) => itemId);
  return v.object({
    outletId: v.string(),
    name: optionalText(100, intl.formatMessage(messages.nameTooLong)),
    counted: v.pipe(
      v.object(Object.fromEntries(itemIds.map((id) => [id, quantity]))),
      v.rawTransform(({ dataset: { value }, addIssue, NEVER }) => {
        const filled = itemIds.flatMap((itemId) => {
          const countedQuantity = value[itemId];
          return countedQuantity === null ? [] : [{ itemId, countedQuantity }];
        });
        if (filled.length > 0 && filled.length <= maxLines) return filled;
        const isEmpty = filled.length === 0;
        const key = isEmpty ? itemIds[0] : filled[maxLines].itemId;
        addIssue({
          message: intl.formatMessage(
            isEmpty ? messages.noLine : messages.tooManyLines,
          ),
          path: [
            { type: "object", origin: "value", input: value, key, value: "" },
          ],
        });
        return NEVER;
      }),
    ),
  });
}
