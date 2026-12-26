import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import * as v from "valibot";
import type {
  ErrorDetail,
  IngredientQuantity,
  Item,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { dotMessage, formatDecimal, parseDecimal } from "../../lib/decimal.ts";

const messages = defineMessages({
  noIngredient: {
    id: "products.line.noIngredient",
    defaultMessage: "Pilih bahan.",
  },
  notPositive: {
    id: "products.line.notPositive",
    defaultMessage: "Isi lebih dari 0.",
  },
  noChange: {
    id: "products.line.noChange",
    defaultMessage: "Isi angka, misalnya 50 atau −30.",
  },
  decimals: {
    id: "products.line.decimals",
    defaultMessage: "Pakai maksimal 3 angka di belakang koma.",
  },
  tooLarge: {
    id: "products.line.tooLarge",
    defaultMessage: "Jumlah terlalu besar.",
  },
  unusable: {
    id: "products.line.unusable",
    defaultMessage: "Bahan ini tidak bisa dipakai lagi. Pilih bahan lain.",
  },
  repeated: {
    id: "products.line.repeated",
    defaultMessage: "Bahan ini sudah ada. Pilih bahan lain.",
  },
  unknown: {
    id: "products.line.unknown",
    defaultMessage: "Bahan tidak dikenal",
  },
});

/** An ingredient and its amount, as the fields of a line hold them. */
export type IngredientLine = {
  /** Null while nobody has picked one. */
  ingredientId: string | null;
  quantity: string;
};

export const newLine: IngredientLine = { ingredientId: null, quantity: "" };

/** How the amount of a line is read: "1.800,5". */
export const quantityRules = { decimals: 3, hasThousands: true };

/** An option adds to a recipe or takes away from it: "+50", "-30". */
type LineKind = { hasSign?: boolean };

/** Turns the fields of a line into what the API takes. */
export function lineSchema(
  intl: IntlShape,
  { hasSign = false }: LineKind = {},
) {
  const missing = intl.formatMessage(
    hasSign ? messages.noChange : messages.notPositive,
  );
  const problems = {
    empty: missing,
    malformed: missing,
    dot: intl.formatMessage(dotMessage),
    decimals: intl.formatMessage(messages.decimals),
  };
  return v.object({
    ingredientId: v.string(intl.formatMessage(messages.noIngredient)),
    quantity: v.pipe(
      v.string(),
      v.rawTransform(({ dataset, addIssue, NEVER }) => {
        const parsed = parseDecimal(dataset.value, {
          ...quantityRules,
          hasSign,
        });
        if ("value" in parsed) return parsed.value;
        addIssue({ message: problems[parsed.problem] });
        return NEVER;
      }),
      v.check((quantity) => quantity !== "0", missing),
      v.check(
        (quantity) => !/^-?\d{10}/.test(quantity),
        intl.formatMessage(messages.tooLarge),
      ),
    ),
  });
}

/** What the API can refuse about a line, and the field that it is about. */
const refusals: Partial<
  Record<ErrorCode, { part: keyof IngredientLine; message: MessageDescriptor }>
> = {
  "E-210007": { part: "ingredientId", message: messages.unusable },
  "E-210014": { part: "ingredientId", message: messages.repeated },
  "E-210017": { part: "quantity", message: messages.notPositive },
};

/** Finds the field of a line in a form that names its lines as the API does. */
export function toRefusedLine(intl: IntlShape, { code, field }: ErrorDetail) {
  const line = /^.*\.\d+/.exec(field)?.[0];
  const refusal = refusals[code];
  if (line === undefined || !refusal) return undefined;
  return {
    // "options.0.lines.1" is "options[0].lines[1]" in a form.
    name: `${line.replaceAll(/\.(\d+)/g, "[$1]")}.${refusal.part}`,
    message: intl.formatMessage(refusal.message),
  };
}

/**
 * The stored lines by the name of the ingredient, which is the order of
 * `ingredients`. The API gives them by id, in an order that nobody can follow.
 */
export function sortLines(
  lines: IngredientQuantity[],
  ingredients: Item[],
): IngredientQuantity[] {
  const place = ({ ingredientId }: IngredientQuantity) =>
    ingredients.findIndex(({ id }) => id === ingredientId);
  return [...lines].sort((a, b) => place(a) - place(b));
}

/** Whether both have the same amounts of the same ingredients. */
export function hasSameLines(
  lines: IngredientQuantity[],
  others: IngredientQuantity[],
): boolean {
  return (
    lines.length === others.length &&
    lines.every(({ ingredientId, quantity }) =>
      others.some(
        (other) =>
          other.ingredientId === ingredientId &&
          // "18" and "18.000". A quantity has 12 digits at most, which a number
          // holds exactly.
          Number(other.quantity) === Number(quantity),
      ),
    )
  );
}

/** What the fields hold for stored lines. */
export function toFormLines(
  intl: IntlShape,
  lines: IngredientQuantity[],
  kind: LineKind = {},
): IngredientLine[] {
  return lines.map(({ ingredientId, quantity }) => ({
    ingredientId,
    quantity: formatDecimal(intl, quantity, kind),
  }));
}

/** The API can store more ingredients than the back office reads. */
export function nameOf(intl: IntlShape, ingredient: Item | undefined): string {
  return ingredient?.name ?? intl.formatMessage(messages.unknown);
}

/** "18 g" */
export function formatQuantity(
  intl: IntlShape,
  quantity: string,
  ingredient: Item | undefined,
  kind: LineKind = {},
): string {
  const amount = formatDecimal(intl, quantity, kind);
  return ingredient ? `${amount}\u00a0${ingredient.unit}` : amount;
}

/** "Biji kopi house blend 18 g" */
export function describeLine(
  intl: IntlShape,
  { ingredientId, quantity }: IngredientQuantity,
  ingredients: Item[],
  kind: LineKind = {},
): string {
  const ingredient = ingredients.find(({ id }) => id === ingredientId);
  const amount = formatQuantity(intl, quantity, ingredient, kind);
  return `${nameOf(intl, ingredient)} ${amount}`;
}
