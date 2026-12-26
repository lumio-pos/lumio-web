import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type {
  Discount,
  DiscountUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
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
  dayUnfinished: {
    id: "discounts.input.dayUnfinished",
    defaultMessage: "Lengkapi tanggalnya, atau kosongkan.",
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
export const wrongDayMessage = defineMessage({
  id: "discounts.input.wrongDay",
  defaultMessage: "Tanggal ini tidak bisa dipakai. Isi tanggal lain.",
});
export const reversedDaysMessage = defineMessage({
  id: "discounts.input.reversedDays",
  defaultMessage: "Hari terakhir tidak boleh sebelum hari pertama.",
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
  /** Empty without a limit, and undefined while it is no date. */
  startsOn: string | undefined;
  endsOn: string | undefined;
};

/**
 * Turns the input into the values of a discount. Only the value of the chosen
 * kind counts. The other one stays in the form as it was typed, and is null here
 * as in every discount.
 */
export function discountSchema(intl: IntlShape) {
  const day = v.pipe(
    v.string(intl.formatMessage(messages.dayUnfinished)),
    v.transform((date) => date || null),
  );
  const shared = {
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(60, intl.formatMessage(messages.nameTooLong)),
    ),
    scope: v.picklist(["line", "order"]),
    requiresBeneficiary: v.boolean(),
    startsOn: day,
    endsOn: day,
  };
  const byKind = v.variant("kind", [
    v.object({
      ...shared,
      kind: v.literal("percent"),
      percent: percentSchema(intl),
      amount: v.pipe(
        v.nullable(v.number()),
        v.transform(() => null),
      ),
    }),
    v.object({
      ...shared,
      kind: v.literal("amount"),
      percent: v.pipe(
        v.string(),
        v.transform(() => null),
      ),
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
  return v.pipe(
    byKind,
    v.forward(
      v.partialCheck(
        [["startsOn"], ["endsOn"]],
        ({ startsOn, endsOn }) => !startsOn || !endsOn || startsOn <= endsOn,
        intl.formatMessage(reversedDaysMessage),
      ),
      ["endsOn"],
    ),
  );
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
  startsOn: "",
  endsOn: "",
};

export function toDiscountInput(discount: Discount): DiscountInput {
  return {
    name: discount.name,
    kind: discount.kind,
    percent: discount.percent?.replace(".", ",") ?? "",
    amount: discount.amount,
    scope: discount.scope,
    requiresBeneficiary: discount.requiresBeneficiary,
    startsOn: discount.startsOn ?? "",
    endsOn: discount.endsOn ?? "",
  };
}

/**
 * What differs from the discount as it was. The rest stays out of the request,
 * or it would undo what somebody else has saved since. What an earlier try has
 * sent goes out again, because it can be stored although no answer came.
 */
export function changesTo(
  discount: Discount,
  values: DiscountValues,
  sentBefore: DiscountUpdate = {},
): Partial<DiscountValues> {
  const changes: Partial<DiscountValues> = { ...values };
  for (const key of Object.keys(values) as (keyof DiscountValues)[]) {
    const isSame = values[key] === discount[key];
    if (isSame && !(key in sentBefore)) delete changes[key];
  }
  return changes;
}
