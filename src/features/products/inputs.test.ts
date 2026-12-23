import { expect, test } from "vitest";
import type { ItemInput } from "../../lib/api/generated/model/index.valibot.ts";
import { bottled, coffee, milkCoffee, water } from "../../testing/products.ts";
import { bintaro, sudirman } from "../../testing/outlets.ts";
import { categoryInput, changedFields, itemInput } from "./inputs.ts";

const photo = {
  originalUrl: "https://photos.example/es-kopi.jpg",
  status: "ready" as const,
  thumbnails: [],
  updatedAt: "2026-12-18T07:20:00.000Z",
};
/** With something in every field that a change can clear. */
const stored = {
  ...milkCoffee,
  barcode: "KOPI-1",
  isStocked: true,
  isTaxed: false,
  unavailableOutletIds: [bintaro.id, sudirman.id],
  currentRecipeVersionId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9300",
  photo,
};
const whole: ItemInput = {
  name: "Es Kopi Susu Gula Aren",
  unit: "gelas",
  barcode: "KOPI-1",
  categoryId: coffee.id,
  price: 22_000,
  isActive: true,
  isIngredient: false,
  isStocked: true,
  isTaxed: false,
  modifierGroupIds: milkCoffee.modifierGroupIds,
  unavailableOutletIds: [bintaro.id, sudirman.id],
};

test.each<Partial<ItemInput>>([
  {},
  { price: 23_000 },
  { price: 0 },
  { name: "Es Kopi Susu" },
  { barcode: null },
  { categoryId: null },
  { isActive: false },
  { modifierGroupIds: [] },
  { unavailableOutletIds: [sudirman.id] },
])("a change of %o sends every other field as it is stored", (changes) => {
  expect(itemInput(stored, changes)).toEqual({ ...whole, ...changes });
});

test("a field of a newer API goes back as it came", () => {
  const newer = { ...stored, preparationMinutes: 4 };

  expect(itemInput(newer, { price: 23_000 })).toEqual({
    ...whole,
    price: 23_000,
    preparationMinutes: 4,
  });
});

test("an item without a barcode, a category and groups keeps none", () => {
  const plain = { ...water, barcode: null, categoryId: null };

  expect(itemInput(plain, { price: 7_000 })).toEqual({
    name: "Aqua 600 ml",
    unit: "botol",
    barcode: null,
    categoryId: null,
    price: 7_000,
    isActive: true,
    isIngredient: false,
    isStocked: true,
    isTaxed: true,
    modifierGroupIds: [],
    unavailableOutletIds: [],
  });
});

test.each([
  [{ name: "Minuman botol" }],
  [{ isActive: false }],
  [{ sortOrder: 0 }],
])("a category keeps the rest at a change of %o", (changes) => {
  expect(categoryInput(bottled, changes)).toEqual({
    name: "Minuman kemasan",
    sortOrder: 4,
    isActive: true,
    ...changes,
  });
});

test("only what differs counts as changed", () => {
  const before = {
    name: "Aqua",
    price: 6_000,
    barcode: null as string | null,
    isTaxed: true,
    unavailableOutletIds: ["a", "b"],
  };

  expect(changedFields(before, { ...before })).toEqual({});
  expect(
    changedFields(before, { ...before, unavailableOutletIds: ["a", "b"] }),
  ).toEqual({});
  expect(
    changedFields(before, {
      ...before,
      price: 0,
      barcode: "8886008101053",
      isTaxed: false,
      unavailableOutletIds: ["a"],
    }),
  ).toEqual({
    price: 0,
    barcode: "8886008101053",
    isTaxed: false,
    unavailableOutletIds: ["a"],
  });
});

test("a field that was emptied counts as changed", () => {
  expect(
    changedFields<{ barcode: string | null }>(
      { barcode: "8886008101053" },
      { barcode: null },
    ),
  ).toEqual({ barcode: null });
});
