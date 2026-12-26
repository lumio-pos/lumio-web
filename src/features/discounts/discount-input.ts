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
  notPicked: {
    id: "discounts.input.notPicked",
    defaultMessage: "Pilih produk dari daftar, atau kosongkan pencarian.",
  },
  noItems: {
    id: "discounts.input.noItems",
    defaultMessage: "Pilih minimal satu produk.",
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
export const wrongQuantityMessage = defineMessage({
  id: "discounts.input.wrongQuantity",
  defaultMessage: "Isi angka bulat 1 sampai 99.",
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
  /** As typed. */
  buyQuantity: string;
  getQuantity: string;
  itemIds: string[];
  /** What is typed in the search for products and not chosen. */
  itemText: string;
  /** Empty without a limit, and undefined while it is no date. */
  startsOn: string | undefined;
  endsOn: string | undefined;
};

/**
 * Turns the input into the values of a discount. Only the value of the chosen
 * kind counts. The others stay in the form as they were typed, and are null here
 * as in every discount.
 */
export function discountSchema(intl: IntlShape) {
  const day = v.pipe(
    v.string(intl.formatMessage(messages.dayUnfinished)),
    v.transform((date) => date || null),
  );
  const unused = v.pipe(
    v.any(),
    v.transform(() => null),
  );
  const shared = {
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(60, intl.formatMessage(messages.nameTooLong)),
    ),
    itemText: v.string(),
    startsOn: day,
    endsOn: day,
  };
  const pickedByCashier = {
    ...shared,
    scope: v.picklist(["line", "order"]),
    requiresBeneficiary: v.boolean(),
    buyQuantity: unused,
    getQuantity: unused,
    itemIds: unused,
  };
  const byKind = v.variant("kind", [
    v.object({
      ...pickedByCashier,
      kind: v.literal("percent"),
      percent: percentSchema(intl),
      amount: unused,
    }),
    v.object({
      ...pickedByCashier,
      kind: v.literal("amount"),
      percent: unused,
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
    v.object({
      ...shared,
      kind: v.literal("buy_get"),
      percent: unused,
      amount: unused,
      // The API takes nothing else for this kind.
      scope: v.pipe(
        v.nullable(v.string()),
        v.transform(() => "line" as const),
      ),
      requiresBeneficiary: v.pipe(
        v.boolean(),
        v.transform(() => false),
      ),
      buyQuantity: quantitySchema(intl),
      getQuantity: quantitySchema(intl),
      itemIds: v.pipe(
        v.array(v.string()),
        v.minLength(1, intl.formatMessage(messages.noItems)),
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
    v.forward(
      v.partialCheck(
        [["kind"], ["itemText"]],
        ({ kind, itemText }) => kind !== "buy_get" || !itemText.trim(),
        intl.formatMessage(messages.notPicked),
      ),
      ["itemIds"],
    ),
    v.transform(({ itemText: _, ...values }) => values),
  );
}

export type DiscountValues = v.InferOutput<ReturnType<typeof discountSchema>>;

/** A whole number of units, or undefined for any other text. */
export function parseQuantity(text: string): number | undefined {
  return /^\s*0*[1-9]\d?\s*$/.test(text) ? Number(text) : undefined;
}

function quantitySchema(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.transform(parseQuantity),
    v.number(intl.formatMessage(wrongQuantityMessage)),
  );
}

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
  buyQuantity: "2",
  getQuantity: "1",
  itemIds: [],
  itemText: "",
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
    buyQuantity: String(discount.buyQuantity ?? ""),
    getQuantity: String(discount.getQuantity ?? ""),
    itemIds: discount.itemIds ?? [],
    itemText: "",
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
): DiscountUpdate {
  const changes: Partial<DiscountValues> = { ...values };
  for (const key of Object.keys(values) as (keyof DiscountValues)[]) {
    const isSame =
      key === "itemIds"
        ? hasSameIds(values.itemIds, discount.itemIds)
        : values[key] === discount[key];
    if (isSame && !(key in sentBefore)) delete changes[key];
  }
  // What the kind has not is null in both, so no such field is left.
  return changes as DiscountUpdate;
}

/** The API gives them in an order of its own. */
function hasSameIds(ids: string[] | null, others: string[] | null): boolean {
  const sorted = (list: string[] | null) => [...(list ?? [])].sort().join();
  return sorted(ids) === sorted(others);
}
