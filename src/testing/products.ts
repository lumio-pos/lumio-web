import type {
  BillSettings,
  Category,
  Item,
  ItemCreate,
  ItemInput,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro, kemang, sudirman } from "./outlets.ts";

// The catalogue as the design draws it, for a business with three outlets.
export const outlets = [bintaro, kemang, sudirman];

const createdAt = "2026-12-01T02:00:00.000Z";
const itemId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b90${end}`;
const categoryId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b91${end}`;
const groupId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b92${end}`;

export function category(
  end: string,
  name: string,
  changes: Partial<Category> = {},
): Category {
  return {
    id: categoryId(end),
    name,
    sortOrder: Number(end),
    isActive: true,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export const coffee = category("00", "Kopi");
export const tea = category("01", "Teh & non-kopi");
export const food = category("02", "Makanan");
export const bakery = category("03", "Roti & kue");
export const bottled = category("04", "Minuman kemasan");
export const seasonal = category("05", "Menu Lebaran", { isActive: false });
/** In the order of the till. */
export const categories = [coffee, tea, food, bakery, bottled, seasonal];

export function product(
  end: string,
  name: string,
  changes: Partial<Item> = {},
): Item {
  return {
    id: itemId(end),
    name,
    unit: "pcs",
    barcode: null,
    categoryId: null,
    price: 10_000,
    isActive: true,
    isIngredient: false,
    isStocked: false,
    isTaxed: true,
    modifierGroupIds: [],
    unavailableOutletIds: [],
    currentRecipeVersionId: null,
    photo: null,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export const milkCoffee = product("00", "Es Kopi Susu Gula Aren", {
  unit: "gelas",
  categoryId: coffee.id,
  price: 22_000,
  modifierGroupIds: [groupId("00"), groupId("01")],
  updatedAt: "2026-12-18T07:20:00.000Z",
});
export const americano = product("01", "Americano", {
  unit: "gelas",
  categoryId: coffee.id,
  price: 18_000,
  modifierGroupIds: [groupId("00"), groupId("01")],
});
export const croissant = product(
  "02",
  "Croissant Cokelat Almond dengan Taburan Gula Halus",
  {
    categoryId: bakery.id,
    price: 28_000,
    unavailableOutletIds: [sudirman.id],
  },
);
export const friedRice = product("03", "Nasi Goreng Kampung Telur Mata Sapi", {
  unit: "porsi",
  categoryId: food.id,
  price: 32_000,
  modifierGroupIds: [groupId("02")],
  unavailableOutletIds: [bintaro.id, sudirman.id],
});
export const water = product("04", "Aqua 600 ml", {
  unit: "botol",
  barcode: "8886008101053",
  categoryId: bottled.id,
  price: 6_000,
  isStocked: true,
});
export const bottledTea = product("05", "Teh Botol Sosro 450 ml", {
  unit: "botol",
  barcode: "8996001600146",
  categoryId: bottled.id,
  price: 8_000,
  isStocked: true,
});
export const matcha = product("06", "Matcha Latte Musim Hujan", {
  unit: "gelas",
  price: 26_000,
  isActive: false,
  modifierGroupIds: [groupId("00"), groupId("01")],
});
export const products = [
  milkCoffee,
  americano,
  croissant,
  friedRice,
  water,
  bottledTea,
  matcha,
];

/** How the business puts the tax on a bill. */
export function billSettings(
  changes: Partial<BillSettings> = {},
): BillSettings {
  return {
    isTaxInclusive: true,
    pbjtRate: "10",
    updatedAt: createdAt,
    ...changes,
  };
}

/** What the API stores for a body. What is left out of it is cleared. */
export function replaceItem(
  item: Item,
  { isIngredient, isTaxed, ...body }: ItemCreate | ItemInput,
): Item {
  return {
    ...item,
    barcode: null,
    categoryId: null,
    price: null,
    modifierGroupIds: [],
    ...body,
    isIngredient: isIngredient ?? false,
    isTaxed: isTaxed ?? true,
    updatedAt: "2026-12-20T03:05:00.000Z",
  };
}

/** What the API answers at the address of the list: one page of what fits. */
export function listProducts(stored: Item[], { searchParams }: URL) {
  const wanted = Object.fromEntries(searchParams);
  const search = wanted.search?.toLowerCase();
  const rows = stored.filter(
    ({ name, barcode, categoryId, isActive, isIngredient }) =>
      (!search ||
        name.toLowerCase().includes(search) ||
        barcode === wanted.search) &&
      (!wanted.barcode || barcode === wanted.barcode) &&
      (!wanted.categoryId || categoryId === wanted.categoryId) &&
      (!wanted.isActive || String(isActive) === wanted.isActive) &&
      (!wanted.isIngredient || String(isIngredient) === wanted.isIngredient),
  );
  const page = Number(wanted.page ?? 1);
  const pageSize = Number(wanted.pageSize ?? 50);
  return {
    result: rows.slice((page - 1) * pageSize, page * pageSize),
    meta: { page, pageSize, total: rows.length },
  };
}
