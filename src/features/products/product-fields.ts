import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type { Item } from "../../lib/api/generated/model/index.valibot.ts";
import { dotMessage, formatDecimal, parseDecimal } from "../../lib/decimal.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "products.fields.nameEmpty",
    defaultMessage: "Tulis nama produk.",
  },
  nameTooLong: {
    id: "products.fields.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 120 karakter.",
  },
  unitEmpty: {
    id: "products.fields.unitEmpty",
    defaultMessage: "Tulis satuannya, misalnya pcs.",
  },
  unitTooLong: {
    id: "products.fields.unitTooLong",
    defaultMessage: "Pakai maksimal 16 karakter.",
  },
  priceEmpty: {
    id: "products.fields.priceEmpty",
    defaultMessage: "Tulis harga jual. Boleh Rp 0.",
  },
  feeEmpty: {
    id: "products.fields.feeEmpty",
    defaultMessage: "Tulis biaya admin. Boleh Rp 0.",
  },
  costMalformed: {
    id: "products.fields.costMalformed",
    defaultMessage: "Isi angkanya saja, misalnya 16.500.",
  },
  costDecimals: {
    id: "products.fields.costDecimals",
    defaultMessage: "Pakai maksimal 4 angka di belakang koma.",
  },
  costTooLarge: {
    id: "products.fields.costTooLarge",
    defaultMessage: "Harga modal terlalu besar.",
  },
  barcodeWrong: {
    id: "products.fields.barcodeWrong",
    defaultMessage:
      "Barcode hanya boleh huruf, angka, dan tanda baca, tanpa spasi.",
  },
  barcodeTooLong: {
    id: "products.fields.barcodeTooLong",
    defaultMessage: "Barcode terlalu panjang. Pakai maksimal 64 karakter.",
  },
});

/** The most characters that the API takes. */
export const longest = { name: 120, barcode: 64, unit: 16 };
/** What the API takes for a barcode: the signs of ASCII without a blank. */
export const barcodePattern = /^[!-~]*$/;

/** What the page of a product lets the person change. */
export type ProductFields = Pick<
  Item,
  | "name"
  | "categoryId"
  | "unit"
  | "saleKind"
  | "price"
  | "costAmount"
  | "barcode"
  | "isTaxed"
  | "isStocked"
  | "modifierGroupIds"
  | "unavailableOutletIds"
>;

/** In the order of the form. */
export const saleKinds = [
  "goods",
  "open_price",
  "pass_through",
  "cash_withdrawal",
] as const satisfies Item["saleKind"][];
export type SaleKind = Item["saleKind"];

/** Money goes through the till to somebody else, and only the fee is sales. */
export function isService(kind: SaleKind): boolean {
  return kind === "pass_through" || kind === "cash_withdrawal";
}

/** What the form of a new product starts with. */
export const newProduct: ProductFields = {
  name: "",
  categoryId: null,
  unit: "",
  saleKind: "goods",
  // Not 0, which is a price as well.
  price: null,
  costAmount: null,
  barcode: null,
  isTaxed: true,
  isStocked: false,
  modifierGroupIds: [],
  unavailableOutletIds: [],
};

/** What the fields hold. An empty barcode or cost is an empty text there. */
export function toFormValues(
  intl: IntlShape,
  {
    name,
    categoryId,
    unit,
    saleKind,
    price,
    costAmount,
    barcode,
    isTaxed,
    isStocked,
    modifierGroupIds,
    unavailableOutletIds,
  }: ProductFields,
) {
  return {
    name,
    categoryId,
    unit,
    saleKind,
    price,
    cost: costAmount === null ? "" : formatDecimal(intl, costAmount),
    barcode: barcode ?? "",
    // A service that becomes goods is taxed, as a new product is.
    isTaxed: isTaxed || isService(saleKind),
    isStocked,
    modifierGroupIds,
    unavailableOutletIds,
  };
}

type SchemaOptions = {
  saleKind?: SaleKind;
  /** Without the right the field is not there, and the cost is no input. */
  canViewCosts?: boolean;
};

/** Checks what the fields hold. `toProductInput` makes the body out of it. */
export function productSchema(
  intl: IntlShape,
  { saleKind = "goods", canViewCosts = false }: SchemaOptions = {},
) {
  const costProblems = {
    malformed: intl.formatMessage(messages.costMalformed),
    dot: intl.formatMessage(dotMessage),
    decimals: intl.formatMessage(messages.costDecimals),
  };
  return v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(longest.name, intl.formatMessage(messages.nameTooLong)),
    ),
    categoryId: v.nullable(v.string()),
    unit: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.unitEmpty)),
      v.maxCodePoints(longest.unit, intl.formatMessage(messages.unitTooLong)),
    ),
    saleKind: v.picklist(saleKinds),
    price: v.number(
      intl.formatMessage(
        isService(saleKind) ? messages.feeEmpty : messages.priceEmpty,
      ),
    ),
    cost: v.pipe(
      v.string(),
      v.rawTransform(({ dataset, addIssue, NEVER }) => {
        if (!canViewCosts) return undefined;
        const parsed = parseDecimal(dataset.value, {
          decimals: 4,
          hasThousands: true,
        });
        if ("value" in parsed) return parsed.value;
        if (parsed.problem === "empty") return null;
        addIssue({ message: costProblems[parsed.problem] });
        return NEVER;
      }),
      v.check(
        (cost) => !/^\d{10}/.test(cost ?? ""),
        intl.formatMessage(messages.costTooLarge),
      ),
    ),
    barcode: v.pipe(
      v.string(),
      v.trim(),
      v.regex(barcodePattern, intl.formatMessage(messages.barcodeWrong)),
      v.maxLength(longest.barcode, intl.formatMessage(messages.barcodeTooLong)),
      v.transform((barcode) => barcode || null),
    ),
    isTaxed: v.boolean(),
    isStocked: v.boolean(),
    modifierGroupIds: v.array(v.string()),
    unavailableOutletIds: v.array(v.string()),
  });
}

/** What the API takes. A service has no tax and no stock of its own. */
export function toProductInput({
  cost,
  ...fields
}: v.InferOutput<ReturnType<typeof productSchema>>) {
  const canHaveBoth = !isService(fields.saleKind);
  return {
    ...fields,
    ...(cost !== undefined && { costAmount: cost }),
    isTaxed: canHaveBoth && fields.isTaxed,
    isStocked: canHaveBoth && fields.isStocked,
  };
}

export type ProductInput = ReturnType<typeof toProductInput>;
