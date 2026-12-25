import type { Page } from "@playwright/test";
import type {
  Category,
  Item,
  ModifierGroup,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  billSettings,
  categories,
  coffee,
  extras,
  listOptionGroups,
  listProducts,
  milkCoffee,
  option,
  optionGroup,
  optionGroups,
  outlets,
  product,
  products,
  sizes,
  sugar,
  tea,
} from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

/** The lists for the address of each request, as the API filters them. */
const listOf = (stored: Item[]) => (url: URL) => {
  const { result, meta } = listProducts(stored, url);
  return ok(result, meta);
};
const groupsOf = (stored: ModifierGroup[]) => (url: URL) => {
  const { result, meta } = listOptionGroups(stored, url);
  return ok(result, meta);
};

test.beforeEach(({ api }) => {
  api.answer(
    "getSession",
    ok(
      session({
        permissions: allPermissions,
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listCategories", ok(categories, { total: categories.length }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("listItems", listOf(products));
  api.answer("listModifierGroups", groupsOf(optionGroups));
  api.answer("listRecipeVersions", ok([], { total: 0 }));
  api.answer("getItem", (url) => {
    const found = products.find(({ id }) => url.pathname.endsWith(id));
    return found ? ok(found) : fail(404, "E-210009");
  });
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page, name: string) => page.getByRole("textbox", { name });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const rowMenu = (page: Page, name: string) =>
  button(page, `Aksi untuk ${name}`);

test("shows the groups and one of them as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/products");
  await page
    .getByRole("navigation", { name: "Bagian produk" })
    .getByRole("link", { name: "Grup pilihan" })
    .click();

  await expect(title(page)).toBeFocused();
  await expect(page).toHaveTitle("Grup pilihan · Lumio");
  await expect(
    page.getByRole("table", { name: "Grup pilihan" }).getByRole("row"),
  ).toHaveText([
    "GrupAturanDipakai diStatusAksi",
    "Level gulaNormal, Kurang manis, Tanpa gulaWajib, pilih 12 produkAktifAksi untuk Level gula",
    "Level pedasTidak pedas, Sedang, Pedas, Extra pedasWajib, pilih 11 produkAktifAksi untuk Level pedas",
    "SuhuPanas, DinginWajib, pilih 1Belum dipakaiAktifAksi untuk Suhu",
    "TambahanExtra shot +Rp 6.000, Oat milk +Rp 8.000, Sirup karamel +Rp 5.000Opsional, maks. 3Belum dipakaiAktifAksi untuk Tambahan",
    "Topping LebaranKacang mete +Rp 4.000, Kurma +Rp 3.000Opsional, maks. 2Belum dipakaiDiarsipkanAksi untuk Topping Lebaran",
    "UkuranRegular, Large +Rp 5.000Wajib, pilih 12 produkAktifAksi untuk Ukuran",
  ]);
  await checkPage();

  await rowMenu(page, extras.name).click();
  await page.getByRole("menuitem", { name: "Ubah grup pilihan" }).click();
  const drawer = page.getByRole("dialog", { name: "Ubah grup pilihan" });
  await expect(field(page, "Nama grup")).toBeFocused();
  await expect(field(page, "Harga tambahan pilihan 2")).toHaveValue(
    "+Rp\u00a08.000",
  );
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(rowMenu(page, extras.name)).toBeFocused();
});

test("the keyboard alone makes a group that works and puts it on a product", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/products/option-groups");
  await button(page, "Buat grup pilihan").focus();
  await page.keyboard.press("Enter");
  await expect(field(page, "Nama grup")).toBeFocused();
  await page.keyboard.type("Susu");
  await page.keyboard.press(tab);
  await expect(field(page, "Minimal dipilih")).toBeFocused();
  await page.keyboard.type("2");
  await field(page, "Nama pilihan 1").focus();
  await page.keyboard.type("Susu sapi");
  await button(page, "Tambah pilihan").focus();
  await page.keyboard.press("Enter");
  await expect(field(page, "Nama pilihan 2")).toBeFocused();
  await page.keyboard.type("Oat milk");
  await page.keyboard.press(tab);
  await page.keyboard.type("8000");
  await page.keyboard.press("Enter");

  // At least 2 of at most 1.
  const maximum = field(page, "Maksimal dipilih");
  await expect(maximum).toBeFocused();
  await expect(maximum).toHaveAccessibleDescription(
    /^Tidak boleh di bawah 2\./,
  );
  await checkPage();
  expect(api.requests("createModifierGroup")).toEqual([]);

  const milk = optionGroup(
    "99",
    "Susu",
    [option("90", "Susu sapi"), option("91", "Oat milk", 8_000)],
    { minChoices: 0 },
  );
  api.answer("createModifierGroup", ok(milk));
  api.answer("listModifierGroups", groupsOf([...optionGroups, milk]));
  await field(page, "Minimal dipilih").fill("0");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Grup pilihan disimpan")).toBeVisible();
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("rowheader", { name: /^Susu/ })).toBeVisible();
  expect(api.requests("createModifierGroup")[0]?.body).toMatchObject({
    name: "Susu",
    minChoices: 0,
    maxChoices: 1,
    options: [
      { name: "Susu sapi", priceDelta: 0 },
      { name: "Oat milk", priceDelta: 8_000 },
    ],
  });

  await page.goto(`/products/${milkCoffee.id}`);
  const add = button(page, "Tambah grup pilihan");
  // It is off until the groups are there, and takes no focus before.
  await expect(add).toBeEnabled();
  await add.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Sus");
  await expect(
    page.getByRole("menuitem", { name: "Susu Susu sapi, Oat milk +Rp 8.000" }),
  ).toBeFocused();
  await checkPage();
  await page.keyboard.press("Enter");
  await expect(add).toBeFocused();
  const names = page
    .getByRole("table", { name: "Grup pilihan" })
    .getByRole("rowheader");
  await expect(names).toHaveText([/^Ukuran/, /^Level gula/, /^Susu/]);
  const up = button(page, "Naikkan Susu");
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(names).toHaveText([/^Ukuran/, /^Susu/, /^Level gula/]);
  await expect(up).toBeFocused();
  await checkPage();

  const modifierGroupIds = [sizes.id, milk.id, sugar.id];
  api.answer("updateItem", ok({ ...milkCoffee, modifierGroupIds }));
  await button(page, "Simpan perubahan").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Perubahan disimpan")).toBeVisible();
  expect(api.requests("updateItem").map(({ body }) => body)).toMatchObject([
    { name: milkCoffee.name, price: milkCoffee.price, modifierGroupIds },
  ]);
});

test("every button of a group shows in a window of 1280", async ({ page }) => {
  // High enough for the whole form: only the width is in question here.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto(`/products/${milkCoffee.id}`);
  // What a scrollbar takes in Windows. The browsers of the tests show none.
  await page.addStyleTag({ content: "html { padding-right: 17px; }" });

  await expect(button(page, `Hapus ${sizes.name}`)).toBeInViewport({
    ratio: 1,
  });
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("a category moves with a touch", async ({ page, api, checkPage }) => {
    let stored = [coffee, tea];
    api.answer("listCategories", () => ok(stored, { total: 2 }));
    api.answer("updateCategory", (url) => {
      const moved = stored.find(({ id }) => url.pathname.endsWith(id))!;
      const place = moved === coffee ? 1 : 0;
      stored = stored
        .map((each): Category =>
          each.id === moved.id ? { ...each, sortOrder: place } : each,
        )
        .sort((one, other) => one.sortOrder - other.sortOrder);
      return ok({ ...moved, sortOrder: place });
    });
    await page.goto("/products/categories");
    const names = page.getByRole("rowheader");
    await expect(names).toHaveText([coffee.name, tea.name]);
    await checkPage();

    await button(page, `Turunkan ${coffee.name}`).tap();

    await expect(names).toHaveText([tea.name, coffee.name]);
    await expect
      .poll(() => api.requests("updateCategory").map(({ body }) => body))
      .toEqual([
        { name: tea.name, sortOrder: 0, isActive: true },
        { name: coffee.name, sortOrder: 1, isActive: true },
      ]);
    await expect(names).toHaveText([tea.name, coffee.name]);
    await checkPage();
  });

  test("the longest names fit", async ({ page, api, checkPage }) => {
    const name = "Pilihan".repeat(12).slice(0, 80);
    const long = optionGroup(
      "00",
      name,
      Array.from({ length: 50 }, (_, index) =>
        option(`${index + 10}`, name, 999_999_999),
      ),
      { minChoices: 10, maxChoices: 50 },
    );
    const archived = optionGroup("01", name, [option("00", name)], {
      isActive: false,
    });
    const other = optionGroup("02", name, long.options);
    const item = product("00", "Kopi", {
      modifierGroupIds: [long.id, archived.id],
    });
    api.answer("listModifierGroups", groupsOf([long, archived, other]));
    api.answer("listItems", listOf([item]));
    api.answer("getItem", ok(item));
    await page.goto("/products/option-groups");
    await expect(page.getByText("3 grup pilihan")).toBeVisible();
    await checkPage();

    await rowMenu(page, name).first().scrollIntoViewIfNeeded();
    await rowMenu(page, name).first().tap();
    await page.getByRole("menuitem", { name: "Ubah grup pilihan" }).tap();
    await expect(field(page, "Nama pilihan 50")).toHaveValue(name);
    await checkPage();

    await page.goto(`/products/${item.id}`);
    await expect(page.getByText("Diarsipkan")).toBeVisible();
    await button(page, "Tambah grup pilihan").tap();
    const menu = page.getByRole("menu");
    await expect(menu).toBeInViewport();
    await checkPage();
    await menu.getByRole("menuitem").tap();
    await expect(
      page.getByRole("table", { name: "Grup pilihan" }).getByRole("rowheader"),
    ).toHaveCount(3);
    await checkPage();
  });
});
