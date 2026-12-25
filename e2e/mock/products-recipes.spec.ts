import type { Page } from "@playwright/test";
import type {
  Item,
  ModifierGroup,
  RecipeVersion,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import {
  beans,
  caramel,
  cup,
  ingredient,
  ingredients,
  milk,
} from "../../src/testing/ingredients.ts";
import { kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  billSettings,
  categories,
  listOptionGroups,
  listProducts,
  option,
  optionGroup,
  optionGroups,
  products,
  toPage,
} from "../../src/testing/products.ts";
import {
  coffeeWithRecipe,
  quantity,
  recipe,
  recipeVersion,
  versions,
} from "../../src/testing/recipes.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { levels } from "../../src/testing/stock.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const items = [coffeeWithRecipe, ...products.slice(1), ...ingredients];

/** The lists for the address of each request, as the API filters them. */
const listOf = (stored: Item[]) => (url: URL) => {
  const { result, meta } = listProducts(stored, url);
  return ok(result, meta);
};
const groupsOf = (stored: ModifierGroup[]) => (url: URL) => {
  const { result, meta } = listOptionGroups(stored, url);
  return ok(result, meta);
};
const versionsOf = (stored: RecipeVersion[]) => (url: URL) => {
  const { result, meta } = toPage(stored, url);
  return ok(result, meta);
};

test.beforeEach(({ api }) => {
  // One outlet, so that a recipe has one cost.
  api.answer(
    "getSession",
    ok(session({ permissions: allPermissions, outletIds: [kemang.id] })),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok([kemang], { total: 1 }));
  api.answer("listCategories", ok(categories, { total: categories.length }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("listItems", listOf(items));
  api.answer("getItem", ok(coffeeWithRecipe));
  api.answer("listModifierGroups", groupsOf(optionGroups));
  api.answer("listRecipeVersions", versionsOf(versions));
  api.answer("getStockLevel", (url) => {
    const level = levels.find(({ itemId }) => url.pathname.endsWith(itemId));
    return level ? ok(level) : fail(404, "E-220001");
  });
});

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const card = (page: Page) => page.getByRole("region", { name: "Resep" });
const history = (page: Page) =>
  page.getByRole("dialog", { name: "Riwayat resep" });
const openCoffee = (page: Page) =>
  page.goto(`/products/${coffeeWithRecipe.id}`);

test("shows a recipe, its cost and its versions as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openCoffee(page);

  await expect(card(page)).toContainText(
    "Versi 3 berlaku sejak 18 Des 2026, 10.12.",
  );
  await expect(card(page)).toContainText(
    "44% dari harga jual Rp 22.000. Es batu tidak dilacak, jadi tidak dihitung.Rp 9.580",
  );
  await checkPage();

  await button(page, "Riwayat versi").click();
  await expect(history(page).getByRole("listitem")).toHaveText([
    /^Versi 3Dipakai18 Des 2026, 10\.12.*Perubahan: Susu UHT full cream 180\sml jadi 150\sml$/,
    /^Versi 22 Des 2026, 08\.40.*Perubahan: Tambah Cup plastik 16 oz 1\spcsPakai lagi$/,
    /^Versi 120 Nov 2026, 19\.05.*Perubahan: Resep pertamaPakai lagi$/,
  ]);
  await checkPage();
});

test("the keyboard alone changes a recipe, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await openCoffee(page);
  await button(page, "Tambah bahan").focus();
  await page.keyboard.press("Enter");
  const added = card(page).getByRole("combobox").last();
  await expect(added).toBeFocused();
  await page.keyboard.type("kara");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(added).toHaveValue(caramel.name);
  await page.keyboard.press(tab);
  await expect(field(page, `Jumlah ${caramel.name}`)).toBeFocused();
  await page.keyboard.type("0,5");

  const stored = recipeVersion(4, "2026-12-20T07:32:00.000Z", [
    ...recipe,
    quantity(caramel, "0.5"),
  ]);
  const saved = { ...coffeeWithRecipe, price: 24_000 };
  api.answer("updateItem", ok(saved));
  api.answer("createRecipeVersion", [noConnection, ok(stored)]);
  await field(page, "Harga").fill("24000");
  await page.keyboard.press("Enter");

  const alert = card(page).getByRole("alert");
  await expect(alert).toHaveText(
    "Produk tersimpan, resepnya belum. Coba simpan lagi.",
  );
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(field(page, `Jumlah ${caramel.name}`)).toHaveValue("0,5");
  await checkPage();
  api.answer("getItem", ok(saved));
  api.answer("listRecipeVersions", versionsOf([stored, ...versions]));
  await page.keyboard.press("Enter");

  const toast = page.getByText("Perubahan disimpan");
  await expect(toast).toBeInViewport({ ratio: 1 });
  await expect(alert).toBeHidden();
  await expect(card(page)).toContainText("Versi 4 berlaku sejak");
  expect(api.requests("updateItem")).toHaveLength(1);
  const [first, second, ...more] = api.requests("createRecipeVersion");
  expect(first.body.lines).toHaveLength(6);
  expect(first.body.lines).toContainEqual(quantity(caramel, "0.5"));
  expect(second.body).toEqual(first.body);
  expect(more).toEqual([]);
});

test("an old version comes back as a new one, and none is changed", async ({
  page,
  api,
}) => {
  await openCoffee(page);
  await button(page, "Riwayat versi").click();
  const second = history(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Versi 2" }) });
  const stored = recipeVersion(
    4,
    "2026-12-20T07:32:00.000Z",
    versions[1].lines,
  );
  api.answer("createRecipeVersion", ok(stored));
  api.answer("listRecipeVersions", versionsOf([stored, ...versions]));

  await second.getByRole("button", { name: "Pakai lagi" }).click();

  await expect(
    page.getByText("Versi 2 dipakai lagi sebagai versi 4"),
  ).toBeVisible();
  await expect(history(page).getByRole("listitem")).toHaveText([
    /^Versi 4Dipakai/,
    /^Versi 3.*Pakai lagi$/,
    /^Versi 2.*Pakai lagi$/,
    /^Versi 1.*Pakai lagi$/,
  ]);
  await page.keyboard.press("Escape");
  await expect(button(page, "Riwayat versi")).toBeFocused();
  await expect(field(page, `Jumlah ${milk.name}`)).toHaveValue("180");
});

test("Back asks before typed lines are lost", async ({ page }) => {
  await page.goto("/products");
  await page.getByRole("link", { name: coffeeWithRecipe.name }).click();
  await button(page, `Hapus ${cup.name}`).click();

  await page.goBack();

  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await question.getByRole("button", { name: "Lanjut mengisi" }).click();
  await expect(button(page, `Hapus ${cup.name}`)).toBeHidden();
  await expect(button(page, `Hapus ${beans.name}`)).toBeVisible();
});

test("the keyboard alone adds an ingredient", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  const hazelnut = ingredient("37", "Sirup hazelnut", "ml");
  await page.goto("/products");
  await page
    .getByRole("navigation", { name: "Bagian produk" })
    .getByRole("link", { name: "Bahan baku" })
    .click();
  await expect(page.getByText("7 bahan baku")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await checkPage();

  await button(page, "Tambah bahan baku").focus();
  await page.keyboard.press("Enter");
  await expect(field(page, "Nama bahan baku")).toBeFocused();
  await checkPage();
  await page.keyboard.type(hazelnut.name);
  await page.keyboard.press(tab);
  await page.keyboard.type("ml");
  api.answer("createItem", ok(hazelnut));
  api.answer("listItems", listOf([...items, hazelnut]));
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("rowheader", { name: hazelnut.name }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(api.requests("createItem")).toMatchObject([
    { body: { name: hazelnut.name, unit: "ml", isIngredient: true } },
  ]);
});

test("the keyboard alone lets an option take more of an ingredient", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  const regular = option("60", "Regular");
  const large = option("61", "Large", 5_000, {
    ingredientDeltas: [quantity(milk, "50"), quantity(beans, "9")],
  });
  const cups = optionGroup("10", "Ukuran gelas", [regular, large]);
  api.answer("listModifierGroups", groupsOf([cups]));
  api.answer("getModifierGroup", ok(cups));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/products/option-groups");
  await button(page, `Aksi untuk ${cups.name}`).click();
  await page.getByRole("menuitem", { name: "Ubah grup pilihan" }).click();
  const drawer = page.getByRole("dialog", { name: "Ubah grup pilihan" });
  await expect(drawer.getByRole("listitem")).toContainText([
    "Tidak mengubah resep",
    "Susu UHT full cream +50 ml · Biji kopi house blend +9 g",
  ]);
  await checkPage();

  await button(page, "Atur efek stok").last().focus();
  await page.keyboard.press("Enter");
  const box = page.getByRole("group", {
    name: "Efek ke stok kalau Large dipilih",
  });
  await expect(box.getByRole("heading")).toBeFocused();
  await checkPage();
  await page.keyboard.press(tab);
  await expect(box.getByRole("combobox").first()).toBeFocused();
  await page.keyboard.press(tab);
  await expect(field(page, `Jumlah ${milk.name}`)).toBeFocused();
  await page.keyboard.type("0,0001");
  await page.keyboard.press("Enter");
  await expect(field(page, `Jumlah ${milk.name}`)).toHaveAccessibleDescription(
    /^Pakai maksimal 3 angka di belakang koma\./,
  );
  await checkPage();

  const deltas = [quantity(milk, "60"), quantity(beans, "9")];
  const changed = { ...large, ingredientDeltas: deltas };
  api.answer(
    "updateModifierGroup",
    ok({ ...cups, options: [regular, changed] }),
  );
  await field(page, `Jumlah ${milk.name}`).fill("60");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Perubahan disimpan")).toBeVisible();
  await expect(drawer).toBeHidden();
  expect(api.requests("updateModifierGroup")).toMatchObject([
    { body: { name: cups.name, options: [regular, changed] } },
  ]);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("the longest names fit, and a wrong line comes into view", async ({
    page,
    api,
    checkPage,
  }) => {
    const long = {
      ...beans,
      name: "BijiKopi".repeat(15),
      unit: "karung isi 25 kg",
    };
    api.answer("listItems", listOf([coffeeWithRecipe, long, cup]));
    const group = optionGroup("10", "Ukuran gelas", [
      option("60", "Pilihan".repeat(11), 5_000, {
        ingredientDeltas: [quantity(long, "-999999999.999")],
      }),
    ]);
    api.answer("listModifierGroups", groupsOf([group]));
    api.answer(
      "listRecipeVersions",
      versionsOf([
        recipeVersion(1, versions[0].validFrom, [
          quantity(long, "999999999.999"),
          quantity(cup, "1"),
        ]),
      ]),
    );
    await openCoffee(page);
    await expect(card(page)).toContainText("Rp 260.000.000.850");
    await checkPage();

    const amount = field(page, `Jumlah ${cup.name}`);
    await amount.fill("0");
    await button(page, "Simpan perubahan").tap();
    await expect(amount).toBeFocused();
    await expect(amount).toBeInViewport({ ratio: 1 });
    await expect(amount).toHaveAccessibleDescription(/^Isi lebih dari 0\./);
    await expect(page.getByText("Isi lebih dari 0.")).toBeInViewport({
      ratio: 1,
    });
    expect(api.requests("createRecipeVersion")).toEqual([]);

    await button(page, "Riwayat versi").tap();
    await expect(history(page)).toBeVisible();
    await checkPage();

    await page.goto("/products/ingredients");
    await expect(page.getByRole("rowheader")).toHaveCount(2);
    await checkPage();
    const menu = button(page, `Aksi untuk ${long.name}`);
    await menu.scrollIntoViewIfNeeded();
    await menu.tap();
    await page.getByRole("menuitem", { name: "Ubah bahan baku" }).tap();
    await expect(field(page, "Satuan")).toHaveValue(long.unit);
    await checkPage();

    await page.goto("/products/option-groups");
    await button(page, `Aksi untuk ${group.name}`).tap();
    await page.getByRole("menuitem", { name: "Ubah grup pilihan" }).tap();
    await expect(page.getByRole("dialog")).toContainText("-999.999.999,999");
    await checkPage();
    await button(page, "Atur efek stok").tap();
    await expect(field(page, `Jumlah ${long.name}`)).toHaveValue(
      "-999.999.999,999",
    );
    await checkPage();
  });
});
