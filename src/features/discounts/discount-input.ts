import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import { parseDecimal } from "../../lib/decimal.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "discounts.input.nameEmpty",
    defaultMessage: "Tulis nama diskon.",
  },
  nameTooLong: {
    id: "discounts.input.nameTooLong",
    defaultMessage: "Nama diskon terlalu panjang. Pakai maksimal 60 karakter.",
  },
  percentEmpty: {
    id: "discounts.input.percentEmpty",
    defaultMessage: "Tulis besar diskon.",
  },
  amountEmpty: {
    id: "discounts.input.amountEmpty",
    defaultMessage: "Tulis besar potongan.",
  },
});
/** Also for a value that the API refuses. */
export const wrongPercentMessage = defineMessage({
  id: "discounts.input.wrongPercent",
  defaultMessage: "Isi angka 1 sampai 100, misalnya 10 atau 7,5.",
});
export const wrongAmountMessage = defineMessage({
  id: "discounts.input.wrongAmount",
  defaultMessage: "Potongan paling kecil Rp 1.",
});

/** What the fields of a discount hold. */
export type DiscountInput = {
  name: string;
  /** The id of an option card, as is `scope`. */
  kind: string | null;
  /** As typed, such as "7,5". */
  percent: string;
  amount: number | null;
  scope: string | null;
  requiresBeneficiary: boolean;
};

/**
 * Turns the input into what the API takes. Only the value of the chosen kind is
 * checked. The other one stays as it was typed, and nobody sends it.
 */
export function discountSchema(intl: IntlShape) {
  const shared = {
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(60, intl.formatMessage(messages.nameTooLong)),
    ),
    scope: v.picklist(["line", "order"]),
    requiresBeneficiary: v.boolean(),
  };
  return v.variant("kind", [
    v.object({
      ...shared,
      kind: v.literal("percent"),
      percent: percentSchema(intl),
      amount: v.nullable(v.number()),
    }),
    v.object({
      ...shared,
      kind: v.literal("amount"),
      percent: v.string(),
      amount: v.pipe(
        v.nullable(v.number()),
        v.check(
          (amount) => amount !== null,
          intl.formatMessage(messages.amountEmpty),
        ),
        v.check(
          (amount) => amount !== 0,
          intl.formatMessage(wrongAmountMessage),
        ),
      ),
    }),
  ]);
}

export type DiscountValues = v.InferOutput<ReturnType<typeof discountSchema>>;

function percentSchema(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const parsed = parseDecimal(dataset.value, { decimals: 2 });
      if ("value" in parsed) {
        const percent = Number(parsed.value);
        if (percent >= 1 && percent <= 100) return parsed.value;
      }
      const isEmpty = "problem" in parsed && parsed.problem === "empty";
      addIssue({
        message: intl.formatMessage(
          isEmpty ? messages.percentEmpty : wrongPercentMessage,
        ),
      });
      return NEVER;
    }),
  );
}

export const newDiscountInput: DiscountInput = {
  name: "",
  kind: "percent",
  percent: "",
  amount: null,
  scope: "line",
  requiresBeneficiary: false,
};
