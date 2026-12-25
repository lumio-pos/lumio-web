import { expect, test } from "vitest";
import type { ItemInput } from "../../lib/api/generated/model/index.valibot.ts";
import { bintaro, sudirman } from "../../testing/outlets.ts";
import {
  bottled,
  coffee,
  milkCoffee,
  option,
  optionGroup,
  readyPhoto,
  water,
} from "../../testing/products.ts";
import {
  categoryInput,
  changedFields,
  itemInput,
  optionGroupInput,
} from "./inputs.ts";

/** With something in every field that a change can clear. */
const stored = {
  ...milkCoffee,
  barcode: "KOPI-1",
  isStocked: true,
  isTaxed: false,
  saleKind: "open_price" as const,
  costAmount: "4500",
  unavailableOutletIds: [bintaro.id, sudirman.id],
  currentRecipeVersionId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9300",
  photo: readyPhoto,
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
  saleKind: "open_price",
  costAmount: "4500",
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
    saleKind: "goods",
    costAmount: null,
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

const milk = [
  { ingredientId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9033", quantity: "50" },
];
const regular = option("00", "Regular");
const large = option("01", "Large", 5_000, { ingredientDeltas: milk });
const huge = option("02", "Jumbo", 9_000, { isActive: false });
const sizes = optionGroup("00", "Ukuran", [regular, large, huge]);

test.each([
  [{ isActive: false }],
  [{ name: "Ukuran gelas" }],
  [{ minChoices: 0, maxChoices: 2 }],
])("a group keeps its options at a change of %o", (changes) => {
  expect(optionGroupInput(sizes, changes)).toEqual({
    name: "Ukuran",
    minChoices: 1,
    maxChoices: 1,
    isActive: true,
    // Without the archived one, which stays archived that way.
    options: [regular, large],
    ...changes,
  });
});

test("an option goes out as it was changed, with a field of a newer API", () => {
  const newer = { ...large, preparationMinutes: 4 };
  const { options } = optionGroupInput(
    { ...sizes, options: [regular, newer, huge] },
    {
      options: [
        {
          id: large.id,
          name: "Besar",
          priceDelta: 6_000,
          ingredientDeltas: [],
        },
        { id: null, name: "Kecil", priceDelta: -2_000, ingredientDeltas: milk },
        { id: huge.id, name: "Jumbo", priceDelta: 9_000, ingredientDeltas: [] },
      ],
    },
  );

  expect(options).toEqual([
    {
      id: large.id,
      name: "Besar",
      priceDelta: 6_000,
      isActive: true,
      ingredientDeltas: [],
      preparationMinutes: 4,
    },
    {
      id: null,
      name: "Kecil",
      priceDelta: -2_000,
      isActive: true,
      ingredientDeltas: milk,
    },
    // Somebody else took it off while the form was open.
    { ...huge, isActive: true },
  ]);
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
