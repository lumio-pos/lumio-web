import type {
  BillSettings,
  Category,
  Item,
  ItemCreate,
  ItemInput,
  ItemPhoto,
  ModifierGroup,
  ModifierGroupCreate,
  ModifierGroupInput,
  ModifierOption,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro, kemang, sudirman } from "./outlets.ts";

// The catalogue as the design draws it, for a business with three outlets.
export const outlets = [bintaro, kemang, sudirman];

const createdAt = "2026-12-01T02:00:00.000Z";
const itemId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b90${end}`;
const categoryId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b91${end}`;
const groupId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b92${end}`;
const optionId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b94${end}`;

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

export function option(
  end: string,
  name: string,
  priceDelta = 0,
  changes: Partial<ModifierOption> = {},
): ModifierOption {
  return {
    id: optionId(end),
    name,
    priceDelta,
    isActive: true,
    ingredientDeltas: [],
    ...changes,
  };
}

/** The cashier has to pick one, unless a change says otherwise. */
export function optionGroup(
  end: string,
  name: string,
  options: ModifierOption[],
  changes: Partial<ModifierGroup> = {},
): ModifierGroup {
  return {
    id: groupId(end),
    name,
    minChoices: 1,
    maxChoices: 1,
    isActive: true,
    options,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export const sizes = optionGroup("00", "Ukuran", [
  option("00", "Regular"),
  option("01", "Large", 5_000),
]);
export const sugar = optionGroup("01", "Level gula", [
  option("10", "Normal"),
  option("11", "Kurang manis"),
  option("12", "Tanpa gula"),
]);
export const heat = optionGroup("02", "Level pedas", [
  option("20", "Tidak pedas"),
  option("21", "Sedang"),
  option("22", "Pedas"),
  option("23", "Extra pedas"),
]);
export const temperature = optionGroup("03", "Suhu", [
  option("30", "Panas"),
  option("31", "Dingin"),
]);
export const extras = optionGroup(
  "04",
  "Tambahan",
  [
    option("40", "Extra shot", 6_000),
    option("41", "Oat milk", 8_000),
    option("42", "Sirup karamel", 5_000),
  ],
  { minChoices: 0, maxChoices: 3 },
);
export const toppings = optionGroup(
  "05",
  "Topping Lebaran",
  [option("50", "Kacang mete", 4_000), option("51", "Kurma", 3_000)],
  { minChoices: 0, maxChoices: 2, isActive: false },
);
/** By name, as the API lists them. */
export const optionGroups = [sugar, heat, temperature, extras, toppings, sizes];

/** With the small pictures that the API makes of it. */
export const readyPhoto: ItemPhoto = {
  originalUrl: "https://photos.example/es-kopi.jpg",
  status: "ready",
  thumbnails: [
    { width: 160, height: 120, url: "https://photos.example/es-kopi-160.jpg" },
    { width: 320, height: 240, url: "https://photos.example/es-kopi-320.jpg" },
  ],
  updatedAt: "2026-12-18T07:20:00.000Z",
};
/** As the API answers right after an upload. */
export const newPhoto: ItemPhoto = {
  originalUrl: "https://photos.example/baru.jpg",
  status: "processing",
  thumbnails: [],
  updatedAt: "2026-12-20T03:05:00.000Z",
};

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
    saleKind: "goods",
    costAmount: null,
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
  modifierGroupIds: [sizes.id, sugar.id],
  updatedAt: "2026-12-18T07:20:00.000Z",
});
export const americano = product("01", "Americano", {
  unit: "gelas",
  categoryId: coffee.id,
  price: 18_000,
  modifierGroupIds: [sizes.id, sugar.id],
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
  modifierGroupIds: [heat.id],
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
  modifierGroupIds: [sizes.id, sugar.id],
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
    saleKind: "goods",
    costAmount: null,
    ...body,
    isIngredient: isIngredient ?? false,
    isTaxed: isTaxed ?? true,
    updatedAt: "2026-12-20T03:05:00.000Z",
  };
}

/**
 * What the API stores for a body. An option without an id gets one, and those
 * that are left out are archived behind the others.
 */
export function replaceOptionGroup(
  group: ModifierGroup,
  { options, ...body }: ModifierGroupCreate | ModifierGroupInput,
): ModifierGroup {
  const kept = options.map((each, index) => ({
    ...each,
    id: each.id ?? optionId(`9${index}`),
  }));
  const archived = group.options
    .filter(({ id }) => kept.every((each) => each.id !== id))
    .map((each) => ({ ...each, isActive: false }));
  return { ...group, ...body, options: [...kept, ...archived] };
}

/** One page of what a list has for its address. */
export function toPage<Row>(rows: Row[], { searchParams }: URL) {
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 50);
  return {
    result: rows.slice((page - 1) * pageSize, page * pageSize),
    meta: { page, pageSize, total: rows.length },
  };
}

/** What the API answers at the address of the list of option groups. */
export function listOptionGroups(stored: ModifierGroup[], url: URL) {
  const isActive = url.searchParams.get("isActive");
  return toPage(
    stored.filter((group) => !isActive || String(group.isActive) === isActive),
    url,
  );
}

/** What the API answers at the address of the list: one page of what fits. */
export function listProducts(stored: Item[], url: URL) {
  const wanted = Object.fromEntries(url.searchParams);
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
  return toPage(rows, url);
}
