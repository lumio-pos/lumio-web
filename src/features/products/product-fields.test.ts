import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { newProduct, productSchema, toFormValues } from "./product-fields.ts";

const schema = productSchema(createIntl({ locale: "id", defaultLocale: "id" }));
const filled = {
  ...toFormValues(newProduct),
  name: "Teh Kotak",
  unit: "pcs",
  price: 5_000,
};

test("cuts the spaces around a text and leaves out an empty barcode", () => {
  const values = {
    ...filled,
    name: " Teh Kotak ",
    unit: " pcs ",
    barcode: " ",
  };

  expect(v.parse(schema, values)).toEqual({ ...filled, barcode: null });
});

test.each([
  [
    "name",
    "🍵".repeat(120),
    "Nama terlalu panjang. Pakai maksimal 120 karakter.",
  ],
  ["unit", "x".repeat(16), "Pakai maksimal 16 karakter."],
  [
    "barcode",
    "8".repeat(64),
    "Barcode terlalu panjang. Pakai maksimal 64 karakter.",
  ],
])("takes a %s as long as the API does", (name, longest, message) => {
  const check = (text: string) =>
    v.safeParse(schema, { ...filled, [name]: text });

  expect(check(longest).success).toBe(true);
  expect(check(`${longest}8`).issues).toMatchObject([{ message }]);
});
