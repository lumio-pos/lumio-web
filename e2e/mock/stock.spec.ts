import type { Page } from "@playwright/test";
import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { listProducts, product } from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import {
  beans,
  bottledTea,
  cup,
  items,
  level,
  levels,
  listAlerts,
  listLevels,
  milk,
  movement,
  outlets,
  palmSugar,
} from "../../src/testing/stock.ts";
import { noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const atKemang = `/stock?outletId=${kemang.id}`;
const goodsInAtKemang = `/stock/goods-in?outletId=${kemang.id}`;

/** The fields of a line of a delivery. */
const lineOf = (page: Page, line: number) => ({
  item: page.getByRole("combobox", { name: `Item, baris ${line}` }),
  quantity: page.getByRole("textbox", { name: `Jumlah, baris ${line}` }),
  total: page.getByRole("textbox", { name: `Total harga, baris ${line}` }),
});

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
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
  api.answer("listItems", (url) => {
    const { result, meta } = listProducts(items, url);
    return ok(result, meta);
  });
  api.answer("listStockLevels", (url) => {
    const { result, meta } = listLevels(levels, url);
    return ok(result, meta);
  });
  api.answer("listStockAlerts", (url) => {
    const { result, meta } = listAlerts(levels, url);
    return ok(result, meta);
  });
});

test("shows the stock of an outlet as the design draws it", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(atKemang);

  const table = page.getByRole("table", { name: "Stok" });
  await expect(table.getByRole("row")).toHaveText([
    "ItemDi tanganBatas menipisBiaya rata-rataStatusAksi",
    "Aqua 600 mlProduk · botol48 botol12 botolRp 3.500 / botolAmanAksi untuk Aqua 600 ml",
    "Biji kopi house blendBahan baku · g4.250 g2.000 gRp 260 / gAmanAksi untuk Biji kopi house blend",
    "Croissant Cokelat Almond dengan Taburan Gula HalusProduk · pcs6 pcs—Rp 14.000 / pcsAmanAksi untuk Croissant Cokelat Almond dengan Taburan Gula Halus",
    "Cup plastik 16 ozBahan baku · pcs-24 pcs100 pcsRp 850 / pcsMinusAksi untuk Cup plastik 16 oz",
    "Gula aren cairBahan baku · ml650 ml1.000 mlRp 45 / mlMenipisAksi untuk Gula aren cair",
    "Susu UHT full creamBahan baku · ml1.800 ml5.000 mlRp 18 / mlMenipisAksi untuk Susu UHT full cream",
    "Teh Botol Sosro 450 mlProduk · botol30 botol12 botolRp 5.200 / botolAmanAksi untuk Teh Botol Sosro 450 ml",
  ]);
  await expect(page.getByText("Rp 1.554.250")).toBeVisible();
  await expect(page.getByText("7 item")).toBeVisible();
  await expect(page).toHaveTitle("Stok · Lumio");
  await checkPage();
});

test("on a phone only the table scrolls sideways, whatever the names are", async ({
  page,
  api,
  checkPage,
}) => {
  const longest = level(
    product("40", "Sirup".repeat(24), { unit: "botol besar 750 ml" }),
    "-999999999999.999",
    { lowStockThreshold: "999999999.999", averageCostAmount: "999999999.9999" },
  );
  api.answer("listStockLevels", ok([longest, ...levels], { total: 8 }));
  api.answer(
    "listOutlets",
    ok([{ ...kemang, name: "Kedai".repeat(20) }, bintaro], { total: 2 }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(atKemang);

  await expect(page.getByRole("rowheader")).toHaveCount(8);
  await checkPage();
});

test("the keyboard alone corrects the stock, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto(atKemang);
  const rowMenu = page.getByRole("button", {
    name: `Aksi untuk ${beans.name}`,
  });
  await rowMenu.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Ubah batas menipis" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  const drawer = page.getByRole("dialog", { name: "Koreksi stok" });
  const quantity = drawer.getByRole("textbox", { name: "Jumlah (g)" });
  const reason = drawer.getByRole("button", { name: /Alasan$/ });
  await expect(drawer).toBeFocused();
  await checkPage();
  for (let step = 0; step < 2; step++) await page.keyboard.press(tab);
  await expect(drawer.getByRole("radio", { name: "Tambah" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(drawer.getByRole("radio", { name: "Kurangi" })).toBeChecked();
  await page.keyboard.press(tab);
  await expect(quantity).toBeFocused();
  await page.keyboard.type("250,5");
  await expect(drawer.getByText("Stok jadi 3.999,5 g.")).toBeVisible();
  await page.keyboard.press(tab);
  await expect(reason).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "Stok awal" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(reason).toHaveText("Salah hitung");
  await expect(reason).toBeFocused();
  await page.keyboard.press(tab);
  await expect(drawer.getByRole("textbox", { name: /^Catatan/ })).toBeFocused();

  const [, saved] = levels;
  api.answer("createStockAdjustment", [noConnection, ok(movement(saved))]);
  await page.keyboard.press("Enter");
  await expect(drawer.getByRole("alert")).toContainText(
    "Tidak bisa terhubung ke Lumio.",
  );
  await expect(quantity).toHaveValue("250,5");
  await checkPage();
  await page.keyboard.press("Enter");

  await expect(page.getByText("Stok dikoreksi")).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  const [first, second, ...more] = api.requests("createStockAdjustment");
  expect(second.body).toEqual(first.body);
  expect(first).toMatchObject({
    path: `/api/outlets/${kemang.id}/stock-adjustments`,
    body: { itemId: beans.id, quantityDelta: "-250.5", reason: "correction" },
  });
  expect(more).toEqual([]);
});

test("enters a delivery as the design draws it", async ({
  page,
  api,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(goodsInAtKemang);
  await page
    .getByRole("textbox", { name: "No. faktur atau nota (opsional)" })
    .fill("INV/2026/12/0412");
  const delivery = [
    { item: milk, quantity: "12000", total: "216000" },
    { item: beans, quantity: "2000", total: "520000" },
    { item: palmSugar, quantity: "2000", total: "96000" },
    { item: cup, quantity: "500", total: "425000" },
  ];
  for (const [index, { item, quantity, total }] of delivery.entries()) {
    if (index > 0) {
      await page.getByRole("button", { name: "Tambah baris" }).click();
    }
    const line = lineOf(page, index + 1);
    await line.item.fill(item.name);
    await page
      .getByRole("option", { name: `${item.name} · ${item.unit}` })
      .click();
    await line.quantity.fill(quantity);
    await line.total.fill(total);
  }

  const lines = page.getByRole("listitem").filter({
    has: page.getByRole("combobox"),
  });
  await expect(lines).toContainText([
    "Rp 18 / ml",
    "Rp 260 / g",
    "Rp 48 / ml",
    "Rp 850 / pcs",
  ]);
  await expect(page.getByText("4 item")).toBeVisible();
  await expect(page.getByText("Rp 1.257.000")).toBeVisible();
  await expect(page).toHaveTitle("Barang masuk · Lumio");
  await checkPage();

  api.answer(
    "createStockReceipt",
    ok(levels.map((saved) => movement(saved, { type: "goods_in" }))),
  );
  await page.getByRole("button", { name: "Simpan barang masuk" }).click();
  await expect(page.getByText("Barang masuk tercatat")).toBeVisible();
  await expect(page).toHaveURL(atKemang);
  expect(api.requests("createStockReceipt")).toMatchObject([
    {
      path: `/api/outlets/${kemang.id}/stock-receipts`,
      body: {
        reference: "INV/2026/12/0412",
        note: null,
        lines: [
          { itemId: milk.id, quantity: "12000", unitCostAmount: "18" },
          { itemId: beans.id, quantity: "2000", unitCostAmount: "260" },
          { itemId: palmSugar.id, quantity: "2000", unitCostAmount: "48" },
          { itemId: cup.id, quantity: "500", unitCostAmount: "850" },
        ],
      },
    },
  ]);
});

test("on a phone a delivery fits, whatever is typed and refused in it", async ({
  page,
  api,
  checkPage,
}) => {
  const longest = product("40", "Sirup".repeat(24), {
    unit: "botol besar 750 ml",
    isStocked: true,
  });
  api.answer("listItems", ok([longest], { total: 1 }));
  api.answer(
    "listOutlets",
    ok([{ ...kemang, name: "Kedai".repeat(20) }, bintaro], { total: 2 }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(goodsInAtKemang);

  const first = lineOf(page, 1);
  // The page scrolls to the field first, as scrolling closes a menu.
  await first.item.click();
  await first.item.fill("sirup");
  await page.getByRole("option").click();
  await first.quantity.fill("0,007");
  await first.total.fill("999999");
  await expect(page.getByText("Rp 142.857.000 / botol besar")).toBeVisible();
  await page.getByRole("button", { name: "Tambah baris" }).click();
  await lineOf(page, 2).quantity.fill("1.5");
  await page.getByRole("button", { name: "Simpan barang masuk" }).click();

  await expect(lineOf(page, 2).item).toBeFocused();
  await expect(
    page.getByText("Pakai koma untuk desimal, misalnya 1,5."),
  ).toBeVisible();
  await checkPage();
  await lineOf(page, 2).item.press("ArrowDown");
  await expect(
    page.getByText("Item ini sudah ada di baris lain."),
  ).toBeVisible();
  await checkPage();
});

test("the keyboard and a scanner enter goods, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto(atKemang);
  await page.getByRole("link", { name: "Barang masuk" }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "Barang masuk" }),
  ).toBeFocused();

  const [first, second] = [lineOf(page, 1), lineOf(page, 2)];
  await first.item.focus();
  await page.keyboard.type(`${bottledTea.barcode}`);
  await page.keyboard.press("Enter");
  // Before there is an answer.
  await page.keyboard.press(tab);
  await expect(first.quantity).toBeFocused();
  await page.keyboard.type("24");
  await expect(first.item).toHaveValue(bottledTea.name);
  await page.keyboard.press(tab);
  await expect(first.total).toBeFocused();
  await page.keyboard.type("124800");
  // The key that many press after a number saves nothing.
  await page.keyboard.press("Enter");
  // Nor does it in the number of the invoice, which a scanner can read too.
  await page.getByRole("textbox", { name: /^No\. faktur/ }).press("Enter");
  await first.total.focus();
  await page.keyboard.press(tab);
  await expect(
    page.getByRole("button", { name: `Hapus ${bottledTea.name}` }),
  ).toBeFocused();
  await page.keyboard.press(tab);
  await expect(
    page.getByRole("button", { name: "Tambah baris" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(second.item).toBeFocused();
  await page.keyboard.type("susu");
  await expect(page.getByRole("option")).toHaveText([
    "Susu UHT full cream · ml",
  ]);
  await checkPage();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(second.item).toHaveValue(milk.name);
  await page.keyboard.press(tab);
  await page.keyboard.type("1500,5");
  await page.keyboard.press(tab);
  await page.keyboard.type("0");

  await page.goBack();
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await expect(question).toBeVisible();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(second.quantity).toHaveValue("1.500,5");

  api.answer("createStockReceipt", [noConnection, ok([movement(levels[5])])]);
  const save = page.getByRole("button", { name: "Simpan barang masuk" });
  await save.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "Tidak bisa terhubung ke Lumio.",
  );
  await expect(first.total).toHaveValue("Rp\u00a0124.800");
  await checkPage();
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByText("Barang masuk tercatat")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Stok" }),
  ).toBeFocused();
  const [lost, repeated, ...more] = api.requests("createStockReceipt");
  expect(repeated.body).toEqual(lost.body);
  expect(lost.body.lines).toEqual([
    { itemId: bottledTea.id, quantity: "24", unitCostAmount: "5200" },
    { itemId: milk.id, quantity: "1500.5", unitCostAmount: "0" },
  ]);
  expect(more).toEqual([]);
});
