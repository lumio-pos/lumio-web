import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type { Item } from "../../lib/api/generated/model/index.valibot.ts";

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
  | "price"
  | "barcode"
  | "isTaxed"
  | "isStocked"
  | "modifierGroupIds"
  | "unavailableOutletIds"
>;

/** What the form of a new product starts with. */
export const newProduct: ProductFields = {
  name: "",
  categoryId: null,
  unit: "",
  // Not 0, which is a price as well.
  price: null,
  barcode: null,
  isTaxed: true,
  isStocked: false,
  modifierGroupIds: [],
  unavailableOutletIds: [],
};

/** What the fields hold. An empty barcode is an empty text there. */
export function toFormValues({
  name,
  categoryId,
  unit,
  price,
  barcode,
  isTaxed,
  isStocked,
  modifierGroupIds,
  unavailableOutletIds,
}: ProductFields) {
  return {
    name,
    categoryId,
    unit,
    price,
    barcode: barcode ?? "",
    isTaxed,
    isStocked,
    modifierGroupIds,
    unavailableOutletIds,
  };
}

/** Turns what the fields hold into what the API takes. */
export function productSchema(intl: IntlShape) {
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
    price: v.number(intl.formatMessage(messages.priceEmpty)),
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

export type ProductInput = v.InferOutput<ReturnType<typeof productSchema>>;
