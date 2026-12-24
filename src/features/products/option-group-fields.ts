import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type {
  ModifierGroup,
  ModifierOption,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  hasSameLines,
  type IngredientLine,
  lineSchema,
  toFormLines,
} from "./ingredient-lines.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "products.optionGroupFields.nameEmpty",
    defaultMessage: "Tulis nama grup.",
  },
  optionEmpty: {
    id: "products.optionGroupFields.optionEmpty",
    defaultMessage: "Tulis nama pilihan.",
  },
  nameTooLong: {
    id: "products.optionGroupFields.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 80 karakter.",
  },
  minWrong: {
    id: "products.optionGroupFields.minWrong",
    defaultMessage: "Isi angka, 0 atau lebih.",
  },
  maxWrong: {
    id: "products.optionGroupFields.maxWrong",
    defaultMessage: "Isi angka, 1 atau lebih.",
  },
});
const maxTooLowMessage = defineMessage<{ min: number }>({
  id: "products.optionGroupFields.maxTooLow",
  defaultMessage: "Tidak boleh di bawah {min, number}.",
});
const tooFewMessage = defineMessage<{ least: number }>({
  id: "products.optionGroupFields.tooFew",
  defaultMessage: "Tambah pilihan. Grup ini butuh minimal {least, number}.",
});

/** An empty price is null and counts as Rp 0. */
type OptionRow = {
  /** Stays with the row when it moves. The API makes the id of a new option. */
  key: string;
  id: string | null;
  name: string;
  priceDelta: number | null;
  /** What it adds to a recipe and takes away from it. */
  ingredientDeltas: IngredientLine[];
};

/** The amounts have a sign: "+50", "-30". */
const effectKind = { hasSign: true };

export function newOption(): OptionRow {
  return {
    key: crypto.randomUUID(),
    id: null,
    name: "",
    priceDelta: null,
    ingredientDeltas: [],
  };
}

/** What an option does to the stock. A 0 does nothing, and no field takes it. */
export function effectsOf(
  option: Pick<ModifierOption, "ingredientDeltas"> | undefined,
) {
  return (option?.ingredientDeltas ?? []).filter(
    ({ quantity }) => Number(quantity) !== 0,
  );
}

/** What the drawer changes of a group, as it is stored. */
export function toOptionGroupFields({
  name,
  minChoices,
  maxChoices,
  options,
}: ModifierGroup): OptionGroupFields {
  return {
    name,
    minChoices,
    maxChoices,
    options: options
      .filter(({ isActive }) => isActive)
      .map(({ id, name, priceDelta, ingredientDeltas }) => ({
        id,
        name,
        priceDelta,
        ingredientDeltas,
      })),
  };
}

/** What the fields hold. A new group starts as the most common one: pick one. */
export function toFormValues(
  intl: IntlShape,
  stored: OptionGroupFields | undefined,
) {
  return {
    name: stored?.name ?? "",
    minChoices: String(stored?.minChoices ?? 1),
    maxChoices: String(stored?.maxChoices ?? 1),
    options: stored?.options.map((option): OptionRow => ({
      ...option,
      key: option.id ?? crypto.randomUUID(),
      ingredientDeltas: toFormLines(intl, effectsOf(option), effectKind),
    })) ?? [newOption()],
  };
}

/** Turns what the fields hold into what the API takes. */
export function optionGroupSchema(intl: IntlShape) {
  const nameOr = (emptyMessage: string) =>
    v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(emptyMessage),
      v.maxCodePoints(80, intl.formatMessage(messages.nameTooLong)),
    );
  const countFrom = (least: number, message: string) =>
    v.pipe(
      v.string(),
      v.nonEmpty(message),
      v.toNumber(),
      v.minValue(least, message),
    );
  return v.pipe(
    v.object({
      name: nameOr(intl.formatMessage(messages.nameEmpty)),
      minChoices: countFrom(0, intl.formatMessage(messages.minWrong)),
      maxChoices: countFrom(1, intl.formatMessage(messages.maxWrong)),
      options: v.array(
        v.pipe(
          v.object({
            key: v.string(),
            id: v.nullable(v.string()),
            name: nameOr(intl.formatMessage(messages.optionEmpty)),
            priceDelta: v.nullable(v.number(), 0),
            ingredientDeltas: v.array(lineSchema(intl, effectKind)),
          }),
          v.transform(({ key: _key, ...option }) => option),
        ),
      ),
    }),
    v.forward(
      v.partialCheck(
        [["minChoices"], ["maxChoices"]],
        ({ minChoices, maxChoices }) => maxChoices >= minChoices,
        ({ input: { minChoices: min } }) =>
          intl.formatMessage(maxTooLowMessage, { min }),
      ),
      ["maxChoices"],
    ),
    v.forward(
      v.partialCheck(
        [["minChoices"], ["options"]],
        ({ minChoices, options }) => options.length >= leastOptions(minChoices),
        ({ input: { minChoices } }) =>
          intl.formatMessage(tooFewMessage, {
            least: leastOptions(minChoices),
          }),
      ),
      ["options"],
    ),
  );
}

/** A group without any option gives the cashier nothing to pick. */
function leastOptions(minChoices: number) {
  return Math.max(minChoices, 1);
}

export type OptionGroupFields = v.InferOutput<
  ReturnType<typeof optionGroupSchema>
>;

/**
 * Gives the effects that nobody has changed as they are stored. The fields show
 * no 0, and write an amount in their own way.
 */
export function withStoredEffects(
  stored: OptionGroupFields,
  { options, ...fields }: OptionGroupFields,
): OptionGroupFields {
  return {
    ...fields,
    options: options.map((option) => {
      const before = stored.options.find(({ id }) => id === option.id);
      return before && hasSameLines(option.ingredientDeltas, effectsOf(before))
        ? { ...option, ingredientDeltas: before.ingredientDeltas }
        : option;
    }),
  };
}
