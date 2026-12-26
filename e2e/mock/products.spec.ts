import type { Page } from "@playwright/test";
import type { Item } from "../../src/lib/api/generated/model/index.valibot.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  americano,
  billSettings,
  categories,
  category,
  coffee,
  listOptionGroups,
  listProducts,
  milkCoffee,
  optionGroups,
  outlets,
  product,
  products,
  water,
} from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const owner = session({
  permissions: allPermissions,
  outletIds: outlets.map(({ id }) => id),
});
const boxedTea = product("10", "Teh Kotak", { price: 5_000 });

/** The list for the address of each request, as the API filters and pages it. */
const listOf = (stored: Item[]) => (url: URL) => {
  const { result, meta } = listProducts(stored, url);
  return ok(result, meta);
};

test.beforeEach(({ api }) => {
  api.answer("getSession", ok(owner));
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listCategories", ok(categories, { total: categories.length }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("listItems", listOf(products));
  api.answer("listModifierGroups", (url) => {
    const { result, meta } = listOptionGroups(optionGroups, url);
    return ok(result, meta);
  });
  api.answer("listRecipeVersions", ok([], { total: 0 }));
  api.answer("getItem", (url) => {
    const found = products.find(({ id }) => url.pathname.endsWith(id));
    return found ? ok(found) : fail(404, "E-210009");
  });
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name });
const rowMenu = (page: Page, name: string) =>
  button(page, `Aksi untuk ${name}`);
const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Bagian produk" })
    .getByRole("link", { name });

test("shows the list and a product as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/products");

  const table = page.getByRole("table", { name: "Produk" });
  await expect(table.getByRole("row")).toHaveText([
    "ProdukKategoriHargaDijual diStatusAksi",
    "Es Kopi Susu Gula Aren2 grup pilihanKopiRp 22.000Semua outletAktifAksi untuk Es Kopi Susu Gula Aren",
    "Americano2 grup pilihanKopiRp 18.000Semua outletAktifAksi untuk Americano",
    "Croissant Cokelat Almond dengan Taburan Gula HalusRoti & kueRp 28.0002 dari 3 outletAktifAksi untuk Croissant Cokelat Almond dengan Taburan Gula Halus",
    "Nasi Goreng Kampung Telur Mata Sapi1 grup pilihanMakananRp 32.000Kopi Senja · Kemang sajaAktifAksi untuk Nasi Goreng Kampung Telur Mata Sapi",
    "Aqua 600 mlBarcode 8886008101053Minuman kemasanRp 6.000Semua outletAktifAksi untuk Aqua 600 ml",
    "Teh Botol Sosro 450 mlBarcode 8996001600146Minuman kemasanRp 8.000Semua outletAktifAksi untuk Teh Botol Sosro 450 ml",
    "Matcha Latte Musim Hujan2 grup pilihanTanpa kategoriRp 26.000Semua outletDiarsipkanAksi untuk Matcha Latte Musim Hujan",
  ]);
  await expect(page.getByText("7 produk")).toBeVisible();
  await expect(page).toHaveTitle("Produk · Lumio");
  await checkPage();

  // A press anywhere in the row opens it.
  await table.getByRole("cell", { name: "Rp 22.000" }).click();
  await expect(title(page)).toHaveText(milkCoffee.name);
  await expect(title(page)).toBeFocused();
  await expect(page).toHaveTitle("Es Kopi Susu Gula Aren · Lumio");
  await expect(
    page.getByText("Terakhir diubah 18 Des 2026, 14.20."),
  ).toBeVisible();
  await expect(field(page, "Harga")).toHaveValue("Rp\u00a022.000");
  await expect(
    page.getByText("Sudah termasuk PBJT, sesuai Pengaturan › Pajak."),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Kopi Senja · Kemang" }),
  ).toBeChecked();
  await checkPage();
});

test("pages and the search come from the API and keep the focus", async ({
  page,
  api,
  checkPage,
}) => {
  const many = Array.from({ length: 120 }, (_, index) =>
    product(index.toString(16).padStart(2, "0"), `Kopi ${index + 1}`),
  );
  api.answer("listItems", listOf(many));
  await page.goto("/products");
  const shown = page.getByText(/^Menampilkan/);
  const next = button(page, "Halaman berikutnya");
  await expect(shown).toHaveText("Menampilkan 1–50 dari 120 produk");

  await next.focus();
  await page.keyboard.press("Enter");
  await expect(shown).toHaveText("Menampilkan 51–100 dari 120 produk");
  await expect(page).toHaveURL("/products?page=2");
  await expect(page.getByRole("rowheader").first()).toHaveText("Kopi 51");
  await page.keyboard.press("Enter");
  await expect(shown).toHaveText("Menampilkan 101–120 dari 120 produk");
  await expect(next).toBeFocused();
  await checkPage();

  const search = page.getByRole("searchbox", {
    name: "Cari nama atau barcode",
  });
  await search.fill("kopi 12");
  await expect(page.getByRole("rowheader")).toHaveText(["Kopi 12", "Kopi 120"]);
  await expect(page).toHaveURL("/products?search=kopi+12");
  await expect(search).toBeFocused();
  await expect(next).toBeHidden();
  await search.fill("kopi pandan");
  await expect(
    page.getByText(
      "Tidak ada produk dengan nama atau barcode “kopi pandan”. Coba kata lain.",
    ),
  ).toBeVisible();
  await checkPage();

  await page
    .getByRole("table")
    .getByRole("button", { name: "Hapus pencarian" })
    .click();
  await expect(shown).toHaveText("Menampilkan 1–50 dari 120 produk");
  await expect(search).toHaveValue("");
  await expect(title(page)).toBeFocused();
});

test("the keyboard alone adds a product, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab: tabKey,
}) => {
  await page.goto("/products?status=active");
  await page.getByRole("link", { name: "Tambah produk" }).focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Tambah produk");
  await expect(title(page)).toBeFocused();
  await checkPage();

  await field(page, "Nama produk").focus();
  await page.keyboard.type(boxedTea.name);
  await page.keyboard.press(tabKey);
  const categorySelect = page.getByRole("button", { name: /Kategori$/ });
  await expect(categorySelect).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("option", { name: "Tanpa kategori" }),
  ).toBeFocused();
  await page.keyboard.type("Min");
  await expect(
    page.getByRole("option", { name: "Minuman kemasan" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(categorySelect).toBeFocused();
  await expect(categorySelect).toHaveText("Minuman kemasan");
  await page.keyboard.press(tabKey);
  await page.keyboard.type("pcs");
  await page.keyboard.press(tabKey);
  await expect(page.getByRole("radio", { name: "Barang" })).toBeFocused();
  await page.keyboard.press(tabKey);
  await page.keyboard.type("5000");
  await expect(field(page, "Harga")).toHaveValue("Rp\u00a05.000");
  await page.keyboard.press(tabKey);
  await page.keyboard.type("3500");
  await expect(field(page, "Harga modal (opsional)")).toHaveValue("3500");
  await page.keyboard.press(tabKey);
  // As a scanner does it.
  await page.keyboard.type("8998866200301");
  await page.keyboard.press("Enter");
  await expect(field(page, "Barcode (opsional)")).toBeFocused();
  await page.keyboard.press(tabKey);
  await expect(button(page, "Tambah grup pilihan")).toBeFocused();
  await page.keyboard.press(tabKey);
  await expect(button(page, "Pilih file")).toBeFocused();
  await page.keyboard.press(tabKey);
  await expect(page.getByRole("checkbox", { name: "Kena PBJT" })).toBeFocused();
  await page.keyboard.press("Space");
  expect(api.requests("createItem")).toEqual([]);

  api.answer("createItem", [noConnection, ok(boxedTea)]);
  // From here on the API knows the product.
  api.answer("listItems", listOf([...products, boxedTea]));
  await field(page, "Nama produk").focus();
  await page.keyboard.press("Enter");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(field(page, "Nama produk")).toHaveValue(boxedTea.name);
  await checkPage();
  await page.keyboard.press("Enter");

  const toast = page.getByText("Produk disimpan");
  await expect(toast).toBeVisible();
  await expect(toast).toBeInViewport({ ratio: 1 });
  // Without the filter of before, which could hide the new product.
  await expect(page).toHaveURL("/products");
  await expect(title(page)).toBeFocused();
  await expect(
    page.getByRole("rowheader", { name: /^Teh Kotak/ }),
  ).toBeVisible();
  const [first, second, ...more] = api.requests("createItem");
  expect(second.body).toEqual(first.body);
  expect(first.body).toMatchObject({
    name: boxedTea.name,
    unit: "pcs",
    saleKind: "goods",
    price: 5_000,
    costAmount: "3500",
    barcode: "8998866200301",
    isTaxed: false,
  });
  expect(more).toEqual([]);

  // Back does not lead to the form again.
  await page.goBack();
  await expect(page).toHaveURL("/products?status=active");
});

test("goods become a service, which keeps its kind and its cost", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto(`/products/${water.id}`);
  await expect(page.getByRole("radio", { name: "Barang" })).toBeChecked();

  await page.getByText("Titipan", { exact: true }).click();
  await field(page, "Biaya admin").fill("2500");
  await field(page, "Harga modal (opsional)").fill("1.000,5");
  for (const name of ["Kena PBJT", "Lacak stok"]) {
    await expect(page.getByRole("checkbox", { name })).not.toBeChecked();
  }
  await checkPage();

  const service: Item = {
    ...water,
    saleKind: "pass_through",
    price: 2_500,
    costAmount: "1000.5",
    isTaxed: false,
    isStocked: false,
  };
  api.answer("updateItem", ok(service));
  await button(page, "Simpan perubahan").click();
  await expect(page.getByText("Perubahan disimpan")).toBeVisible();
  const { saleKind, price, costAmount, isTaxed, isStocked } = service;
  expect(api.requests("updateItem").map(({ body }) => body)).toMatchObject([
    { saleKind, price, costAmount, isTaxed, isStocked },
  ]);

  api.answer("getItem", ok(service));
  await page.reload();
  await expect(page.getByRole("radio", { name: "Titipan" })).toBeChecked();
  await expect(field(page, "Harga modal (opsional)")).toHaveValue("1.000,5");
  await checkPage();
});

test("Back asks before typed input is lost, and not after a save", async ({
  page,
  api,
}) => {
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  const price = field(page, "Harga");
  await page.goto("/products?status=active");
  await page.getByRole("link", { name: milkCoffee.name }).click();
  await price.fill("24000");

  await page.goBack();
  await question.getByRole("button", { name: "Lanjut mengisi" }).click();
  await expect(page).toHaveURL(`/products/${milkCoffee.id}`);
  await expect(price).toHaveValue("Rp\u00a024.000");
  await page.goBack();
  await question.getByRole("button", { name: "Buang" }).click();
  await expect(page).toHaveURL("/products?status=active");
  await expect(title(page)).toBeFocused();

  await rowMenu(page, milkCoffee.name).click();
  await page.getByRole("menuitem", { name: "Ubah harga" }).click();
  await expect(price).toBeFocused();
  await expect(price).toHaveValue("Rp\u00a022.000");
  await price.fill("24000");
  api.answer("updateItem", ok({ ...milkCoffee, price: 24_000 }));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Perubahan disimpan")).toBeVisible();
  expect(api.requests("updateItem").map(({ body }) => body)).toMatchObject([
    { price: 24_000, modifierGroupIds: milkCoffee.modifierGroupIds },
  ]);
  await page.goBack();
  await expect(page).toHaveURL("/products?status=active");
  await expect(question).toBeHidden();
});

test("a category in use leads to its products", async ({ page, checkPage }) => {
  await page.goto("/products");
  await tab(page, "Kategori").click();
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("row", { name: / Kopi 2 Aktif / })).toBeVisible();
  await rowMenu(page, coffee.name).click();
  await page.getByRole("menuitem", { name: "Arsipkan" }).click();

  const refusal = page.getByRole("dialog", {
    name: "Kopi masih punya 2 produk aktif",
  });
  await expect(refusal).toBeVisible();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(refusal).toBeHidden();
  await expect(rowMenu(page, coffee.name)).toBeFocused();

  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Arsipkan" }).click();
  await refusal.getByRole("link", { name: "Lihat produk" }).click();
  await expect(page).toHaveURL(
    `/products?categoryId=${coffee.id}&status=active`,
  );
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("rowheader")).toHaveText([
    /^Es Kopi Susu/,
    /^Americano/,
  ]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a tenant that may only read sees why nothing can be changed", async ({
  page,
  api,
  checkPage,
  tab: tabKey,
}) => {
  api.answer(
    "getSession",
    ok({
      ...owner,
      subscriptionStatus: {
        state: "read_only",
        sellingAllowed: false,
        stateEndsAt: null,
        changedAt: "2026-12-19T02:00:00.000Z",
        suspendedAt: null,
      },
    }),
  );
  await page.goto("/products");
  // Of the tooltip. The description of the button has the same words.
  const reason = page
    .getByText("Langganan berhenti. Bayar tagihan untuk mengubah data.")
    .filter({ visible: true });

  // A link that cannot be used is a button.
  await page.keyboard.press(tabKey);
  await button(page, "Tambah produk").focus();
  await expect(reason).toBeVisible();
  await expect(reason).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/products");
  await checkPage();

  await rowMenu(page, water.name).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Lihat detail" }).click();
  await expect(title(page)).toHaveText(water.name);
  await expect(field(page, "Harga")).not.toBeEditable();
  await page.keyboard.press(tabKey);
  for (const name of ["Arsipkan", "Simpan perubahan"]) {
    await button(page, name).focus();
    await expect(reason).toHaveCount(1);
    await expect(reason).toBeInViewport({ ratio: 1 });
  }
  await checkPage();
});

test("the open tab and a ticked box can be seen when Windows sets the colours", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/products/categories");
  const productsTab = tab(page, "Produk");
  await expect(productsTab).not.toHaveAttribute("aria-current");
  const closed = await productsTab.screenshot();
  await productsTab.click();
  await expect(productsTab).toHaveAttribute("aria-current", "page");
  // Without the look of a pointer above it.
  await page.mouse.move(0, 0);
  expect(closed.equals(await productsTab.screenshot())).toBe(false);

  await page.getByRole("link", { name: americano.name }).click();
  /** The box at the start of the label, without its text. */
  const pictureOf = async (name: string) => {
    const label = page.locator("label").filter({ hasText: name });
    const box = (await label.boundingBox())!;
    return page.screenshot({ clip: { ...box, width: 24 } });
  };
  const ticked = await pictureOf("Kena PBJT");
  expect(ticked.equals(await pictureOf("Lacak stok"))).toBe(false);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("the longest names fit, and a wrong field comes into view", async ({
    page,
    api,
    checkPage,
  }) => {
    const longCategory = category("00", "Minuman".repeat(9).slice(0, 60));
    const long = product("00", "KopiSusu".repeat(15), {
      unit: "gelas isi 500 ml",
      categoryId: longCategory.id,
      price: 999_999_999,
      barcode: "8".repeat(64),
    });
    api.answer("listCategories", ok([longCategory], { total: 1 }));
    api.answer("listItems", listOf([long]));
    api.answer("getItem", ok(long));
    await page.goto("/products");
    await expect(page.getByText("1 produk")).toBeVisible();
    await checkPage();

    await rowMenu(page, long.name).scrollIntoViewIfNeeded();
    await rowMenu(page, long.name).tap();
    await page.getByRole("menuitem", { name: "Ubah produk" }).tap();
    await expect(title(page)).toHaveText(long.name);
    await checkPage();

    const price = field(page, "Harga");
    await price.fill("");
    await button(page, "Simpan perubahan").tap();
    await expect(price).toBeFocused();
    await expect(price).toBeInViewport({ ratio: 1 });
    await expect(price).toHaveAccessibleDescription(
      "Tulis harga jual. Boleh Rp 0.",
    );
    await checkPage();

    await page.goto("/products/categories");
    await rowMenu(page, longCategory.name).scrollIntoViewIfNeeded();
    await rowMenu(page, longCategory.name).tap();
    await page.getByRole("menuitem", { name: "Arsipkan" }).tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    await checkPage();
  });
});
