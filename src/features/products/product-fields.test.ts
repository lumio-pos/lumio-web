import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import {
  newProduct,
  productSchema,
  toFormValues,
  toProductInput,
} from "./product-fields.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });
const schema = productSchema(intl, { canViewCosts: true });
const filled = {
  ...toFormValues(intl, newProduct),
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

  expect(v.parse(schema, values)).toEqual({
    ...filled,
    barcode: null,
    cost: null,
  });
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

test.each([
  ["", null],
  ["0", "0"],
  ["16.500", "16500"],
  ["1.250,5000", "1250.5"],
  ["999.999.999,9999", "999999999.9999"],
])("reads the cost %j as %j", (cost, read) => {
  expect(v.parse(schema, { ...filled, cost }).cost).toBe(read);
});

test.each([
  ["mahal", "Isi angkanya saja, misalnya 16.500."],
  ["-500", "Isi angkanya saja, misalnya 16.500."],
  ["16.5", "Pakai koma untuk desimal, misalnya 1,5."],
  ["1,23456", "Pakai maksimal 4 angka di belakang koma."],
  ["1.000.000.000", "Harga modal terlalu besar."],
])("refuses the cost %j", (cost, message) => {
  expect(v.safeParse(schema, { ...filled, cost }).issues).toMatchObject([
    { message },
  ]);
});

test("without the right to see costs the cost is never sent or refused", () => {
  const blind = productSchema(intl);

  for (const cost of ["4.500", "mahal"]) {
    const input = toProductInput(v.parse(blind, { ...filled, cost }));
    expect(input).not.toHaveProperty("costAmount");
  }
});

test.each([
  ["goods", true],
  ["open_price", true],
  ["pass_through", false],
  ["cash_withdrawal", false],
] as const)("%s can have a tax and a stock: %s", (saleKind, canHaveBoth) => {
  const values = { ...filled, saleKind, isTaxed: true, isStocked: true };

  expect(toProductInput(v.parse(schema, values))).toMatchObject({
    saleKind,
    isTaxed: canHaveBoth,
    isStocked: canHaveBoth,
  });
});
