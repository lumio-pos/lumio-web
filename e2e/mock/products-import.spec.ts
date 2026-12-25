import type { Page } from "@playwright/test";
import type { ItemImportRow } from "../../src/lib/api/generated/model/index.valibot.ts";
import { importInto } from "../../src/testing/item-import.ts";
import { kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  categories,
  outlets,
  products,
  water,
} from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { stockCount } from "../../src/testing/stock.ts";
import { held, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const columns =
  "Nama;Barcode;Kategori;Harga jual;Harga modal;Satuan;Stok;PBJT;Jenis";
/** A file as a spreadsheet writes it. */
const csv = (...rows: string[]) => [columns, ...rows].join("\r\n");

const button = (page: Page, name: string) => page.getByRole("button", { name });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });

/** Chooses a file in the dialog of the browser, by keyboard. */
async function choose(page: Page, label: string, text: string) {
  const opened = page.waitForEvent("filechooser");
  await button(page, label).focus();
  await page.keyboard.press("Enter");
  const chooser = await opened;
  await chooser.setFiles({
    name: "produk.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(text),
  });
}

/** What the API answers to these rows, first as a dry run. */
function answersTo(rows: ItemImportRow[]) {
  const before = { items: products, categories };
  const { outcome, ...after } = importInto(before, { isDryRun: false, rows });
  const check = (stored: typeof before) =>
    ok(importInto(stored, { isDryRun: true, rows }).outcome);
  return {
    checked: check(before),
    imported: ok(outcome),
    checkedAgain: check(after),
  };
}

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
  api.answer("listItems", ok(products, { total: products.length }));
});

test("the products of a file come in by keyboard, and their stock after them", async ({
  page,
  api,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/products");
  await page.getByRole("link", { name: "Impor produk" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/products/import");
  await expect(heading(page, "Impor produk")).toBeFocused();
  await checkPage();

  const rows: ItemImportRow[] = [
    { name: "Kopi Tubruk", price: 8_000 },
    { name: water.name, barcode: "8886008101053", price: 6_500 },
    { name: "Gula Pasir", price: 18_500, isStocked: true, isTaxed: false },
  ];
  const text = csv(
    "Kopi Tubruk;;;8.000;;;;;",
    `${water.name};8886008101053;;6.500;;;;;`,
    "Gula Pasir;;;18.500;;;12,5;tidak;",
    "Es Cendol;;;lima ribu;;;;tidak;",
  );
  const { checked, imported, checkedAgain } = answersTo(rows);
  api.answer("importItems", [checked, imported, checkedAgain]);
  await choose(page, "Pilih file", text);

  await expect(page.getByRole("definition")).toHaveText([
    "2 produk",
    "Belum ada di Lumio",
    "1 produk",
    "Sudah ada, isinya diperbarui",
    "0 produk",
    "Isinya sudah sama",
    "1 baris",
    "Tidak ikut diimpor",
  ]);
  await expect(button(page, "Ganti file")).toBeFocused();
  await checkPage();

  await button(page, "Impor 3 produk").focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("radio", { name: "Kena PBJT", exact: true }),
  ).toBeFocused();
  await expect(page.getByText("Pilih salah satu dulu.")).toBeInViewport();
  await checkPage();
  await page.keyboard.press("Space");
  await button(page, "Impor 3 produk").focus();
  await page.keyboard.press("Enter");

  await expect(heading(page, "Hasil impor")).toBeFocused();
  await checkPage();
  expect(api.requests("importItems").map(({ body }) => body)).toEqual([
    { isDryRun: true, rows },
    {
      isDryRun: false,
      rows: [{ ...rows[0], isTaxed: true }, rows[1], rows[2]],
    },
  ]);

  api.answer("listStockLevels", ok([], { total: 0 }));
  await button(page, "Pilih outlet").focus();
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: kemang.name }).press("Enter");
  await button(page, "Catat stok 1 produk").focus();
  await page.keyboard.press("Enter");
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText(
    `Catat stok 1 produk di ${kemang.name}?`,
  );
  await checkPage();
  api.answer("createStockCount", ok(stockCount()));
  await question.getByRole("button", { name: "Catat stok" }).press("Enter");

  await expect(heading(page, "Stok awal")).toBeFocused();
  await expect(
    page.getByText(`Stok awal sudah dicatat di ${kemang.name}.`),
  ).toBeVisible();
  await checkPage();
  expect(api.requests("createStockCount")).toMatchObject([
    {
      path: `/api/outlets/${kemang.id}/stock-counts`,
      body: { lines: [{ countedQuantity: "12.5" }] },
    },
  ]);

  // The browser takes the same file twice.
  await choose(page, "Ganti file", text);
  await expect(page.getByText("Tidak ada yang perlu diimpor")).toBeVisible();
});

test("long names and reasons fit a phone", async ({ page, api, checkPage }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/products/import");
  const name = "Keripik".repeat(17);
  const barcode = "A".repeat(64);
  const { checked } = answersTo([
    { name, barcode, categoryName: "Camilan".repeat(8), price: 999_999_999 },
    { name: "Air Mineral", price: 5_000 },
  ]);
  api.answer("importItems", checked);
  await choose(
    page,
    "Pilih file",
    csv(
      `${name};${barcode};${"Camilan".repeat(8)};999999999;;;;;`,
      "Air Mineral;;;5000;;;;;",
      `${name}lagi;;;5000;;;;;`,
      `Sabun;8,99887E+12;;${"9".repeat(40)};;;;;`,
    ),
  );

  await expect(button(page, "Impor 2 produk")).toBeVisible();
  await checkPage();
  await button(page, "Dilewati (2)").click();
  await page.getByRole("option", { name: "Semua baris (4)" }).click();
  await expect(page.getByRole("rowheader")).toHaveCount(4);
  await checkPage();
});

test("a reload asks first while the products come in", async ({
  page,
  api,
}) => {
  const asksBeforeReload = () =>
    page.evaluate(() => {
      const reload = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(reload);
      return reload.defaultPrevented;
    });
  await page.goto("/products/import");
  const { checked, imported } = answersTo([{ name: "Gula", price: 18_500 }]);
  const slow = held(imported);
  api.answer("importItems", [checked, slow]);
  await choose(page, "Pilih file", csv("Gula;;;18500;;;;tidak;"));
  await expect(button(page, "Impor 1 produk")).toBeVisible();
  expect(await asksBeforeReload()).toBe(false);

  await button(page, "Impor 1 produk").click();
  await expect(page.getByText(/^Mengimpor 0 dari 1 produk/)).toBeVisible();
  expect(await asksBeforeReload()).toBe(true);
  slow.release();
  await expect(heading(page, "Hasil impor")).toBeVisible();
  expect(await asksBeforeReload()).toBe(false);
});

test("a file can be dropped on the card", async ({ page, api, checkPage }) => {
  await page.goto("/products/import");
  api.answer(
    "importItems",
    answersTo([{ name: "Gula", price: 18_500 }]).checked,
  );
  const dataTransfer = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], "produk.csv", { type: "text/csv" }));
    return transfer;
  }, csv("Gula;;;18500;;;;tidak;"));
  const target = page.getByText("Seret file ke sini");
  await target.dispatchEvent("dragover", { dataTransfer });
  await target.dispatchEvent("drop", { dataTransfer });

  await expect(page.getByText("produk.csv")).toBeVisible();
  await expect(button(page, "Impor 1 produk")).toBeVisible();
  await checkPage();
});
