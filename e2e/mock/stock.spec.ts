import type { Page } from "@playwright/test";
import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import { everybody, listed } from "../../src/testing/people.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  billSettings,
  listProducts,
  product,
} from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import {
  beans,
  bottledTea,
  caramel,
  countLine,
  counts,
  cup,
  items,
  level,
  levels,
  listAlerts,
  listCounts,
  listLevels,
  listMovements,
  milk,
  movement,
  movements,
  outlets,
  palmSugar,
  shelf,
  stockCount,
  water,
  weeklyCount,
} from "../../src/testing/stock.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const atKemang = `/stock?outletId=${kemang.id}`;
const historyOfKemang = `/stock/history?outletId=${kemang.id}`;
const goodsInAtKemang = `/stock/goods-in?outletId=${kemang.id}`;
const countsOfKemang = `/stock/counts?outletId=${kemang.id}`;
const newCountAtKemang = `/stock/counts/new?outletId=${kemang.id}`;

const milkLevel = level(milk, "1800", { averageCostAmount: "18" });

/** The fields of a line of a delivery. */
const lineOf = (page: Page, line: number) => ({
  item: page.getByRole("combobox", { name: `Item, baris ${line}` }),
  quantity: page.getByRole("textbox", { name: `Jumlah, baris ${line}` }),
  total: page.getByRole("textbox", { name: `Total harga, baris ${line}` }),
});

/** The field of an item in a count. */
const countOf = (page: Page, { name, unit }: { name: string; unit: string }) =>
  page.getByRole("textbox", { name: `Jumlah ${name} (${unit})` });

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
  api.answer("getStockLevel", ok(milkLevel));
  api.answer("listStaff", (url) => {
    const { rows, total } = listed(everybody, url.searchParams);
    return ok(rows, { total });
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
    "ItemDi tanganBatas menipisBiaya per satuanStatusAksi",
    "Aqua 600 mlProduk · botol48 botol12 botolRp 3.500 / botolAmanAksi untuk Aqua 600 ml",
    "Biji kopi house blendBahan baku · g4.250 g2.000 gRp 260 / gAmanAksi untuk Biji kopi house blend",
    "Croissant Cokelat Almond dengan Taburan Gula HalusProduk · pcs6 pcs—Rp 14.000 / pcsAmanAksi untuk Croissant Cokelat Almond dengan Taburan Gula Halus",
    "Cup plastik 16 ozBahan baku · pcs−24 pcs100 pcsRp 850 / pcsMinusAksi untuk Cup plastik 16 oz",
    "Gula aren cairBahan baku · ml650 ml1.000 mlRp 45 / mlMenipisAksi untuk Gula aren cair",
    "Susu UHT full creamBahan baku · ml1.800 ml5.000 mlRp 18 / mlMenipisAksi untuk Susu UHT full cream",
    "Teh Botol Sosro 450 mlProduk · botol30 botol12 botolRp 5.200 / botolAmanAksi untuk Teh Botol Sosro 450 ml",
  ]);
  await expect(page.getByText("Rp 1.574.650")).toBeVisible();
  await expect(page.getByText("7 item")).toBeVisible();
  await expect(page).toHaveTitle("Stok · Lumio");
  await checkPage();
});

test("a new shop sees the typed costs from its first count on", async ({
  page,
  api,
  checkPage,
}) => {
  const typed = { ...water, costAmount: "2800" };
  const count = stockCount({
    lines: [countLine(level(typed, "0"), "12")],
  });
  let stock = level(typed, "0");
  api.answer("listItems", ok([typed], { total: 1 }));
  api.answer("listStockLevels", (url) => {
    // No level before the first count.
    const stored = stock.onHand === "0" ? [] : [stock];
    const { result, meta } = listLevels(stored, url);
    return ok(result, meta);
  });
  api.answer("createStockCount", ok(count));
  api.answer("getStockCount", ok(count));
  await page.goto(newCountAtKemang);
  await countOf(page, typed).fill("12");
  await page.getByRole("button", { name: "Terapkan opname" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Selisih +Rp 33.600 dicatat di riwayat");
  stock = level(typed, "12");
  await question.getByRole("button", { name: "Terapkan" }).click();
  await expect(
    page.getByRole("definition").filter({ hasText: "+Rp 33.600" }),
  ).toBeVisible();

  await page.goto(atKemang);
  await expect(page.getByText("Rp 33.600")).toBeVisible();
  await expect(page.getByText("Rp 2.800 / botol")).toBeVisible();
  await checkPage();
});

test("shows the new name of an item right after it was changed in Produk", async ({
  page,
  api,
}) => {
  const renamed = { ...water, name: "Aqua botol 600 ml" };
  const menu = page.getByRole("navigation", { name: "Menu utama" });
  api.answer("listCategories", ok([], { total: 0 }));
  api.answer("listModifierGroups", ok([], { total: 0 }));
  api.answer("listRecipeVersions", ok([], { total: 0 }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("getItem", ok(water));
  await page.goto("/stock");
  await expect(page.getByRole("rowheader", { name: water.name })).toBeVisible();

  await menu.getByRole("link", { name: "Produk" }).click();
  await page.getByRole("link", { name: water.name }).click();
  await page.getByRole("textbox", { name: "Nama produk" }).fill(renamed.name);
  api.answer("updateItem", ok(renamed));
  api.answer("getItem", ok(renamed));
  api.answer("listStockLevels", (url) => {
    const { result, meta } = listLevels([level(renamed, "48")], url);
    return ok(result, meta);
  });
  await page.keyboard.press("Enter");
  await expect(page.getByText("Perubahan disimpan")).toBeVisible();
  await menu.getByRole("link", { name: "Stok" }).click();

  await expect(
    page.getByRole("rowheader", { name: renamed.name }),
  ).toBeVisible();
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

test("a save with a name that nobody chose stores nothing and points at it", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto(goodsInAtKemang);
  const [first, second] = [lineOf(page, 1), lineOf(page, 2)];
  await first.item.fill(milk.name);
  await page.getByRole("option", { name: milk.name }).click();
  await first.quantity.fill("12000");
  await first.total.fill("216000");
  await page.getByRole("button", { name: "Tambah baris" }).click();
  await second.item.pressSequentially("sir");
  await expect(page.getByRole("option").first()).toBeVisible();
  await expect(page.getByText("1 item · 1 baris belum lengkap")).toBeVisible();

  await page.keyboard.press(tab);
  await page.getByRole("button", { name: "Simpan barang masuk" }).click();

  await expect(second.item).toBeFocused();
  await expect(second.item).toHaveValue("sir");
  await expect(second.item).toHaveAccessibleDescription("Pilih item.");
  await checkPage();
  expect(api.requests("createStockReceipt")).toEqual([]);
});

test("a delivery outlives a session that ends after a release took the older code away", async ({
  page,
  api,
}) => {
  await page.goto(goodsInAtKemang);
  const { item, quantity, total } = lineOf(page, 1);
  await item.fill(milk.name);
  await page.getByRole("option", { name: milk.name }).click();
  await quantity.fill("12000");
  await total.fill("216000");
  await page.route("**/assets/*.{js,css}", (route) =>
    route.fulfill({ status: 404 }),
  );
  const current = ok(
    session({ permissions: allPermissions, outletIds: [kemang.id] }),
  );
  api.answer("getSession", fail(401, "E-110006"));
  api.answer("createStockReceipt", [fail(401, "E-110006")]);
  await page.getByRole("button", { name: "Simpan barang masuk" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Sesi berakhir. Silakan masuk lagi.",
  );

  api.answer("createSession", [current]);
  api.answer("getSession", current);
  await page.getByRole("textbox", { name: "Kata sandi" }).fill("kopi-tubruk");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(goodsInAtKemang);
  await expect(item).toHaveValue(milk.name);
  await expect(quantity).toHaveValue("12.000");
  await expect(total).toHaveValue("Rp\u00a0216.000");
});

test("shows every change of the stock as the design draws it", async ({
  page,
  api,
  checkPage,
}) => {
  const older = movement(milkLevel, {
    id: `${kemang.id.slice(0, -2)}ff`,
    reason: "other",
    note: "Tumpah di gudang",
    occurredAt: "2026-12-14T03:00:00.000Z",
    businessDate: "2026-12-14",
  });
  api.answer("listStockMovements", (url) => {
    const { result, meta } = listMovements([...movements, older], url, 7);
    return ok(result, meta);
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(historyOfKemang);

  const rows = page.getByRole("table", { name: "Stok" }).getByRole("row");
  await expect(rows).toHaveText([
    "WaktuItemJenisPerubahanNilaiOleh",
    "20 Des, 14.32Susu UHT full creamTerbuangKedaluwarsa−500 ml−Rp 9.000Rina Wijaya",
    "20 Des, 14.05Biji kopi house blendTerjualEs Kopi Susu Gula Aren−36 g−Rp 9.360Budi Santoso",
    "20 Des, 13.10Cup plastik 16 ozTerjualStok jadi minus−2 pcs−Rp 1.700Sari Dewi",
    "20 Des, 09.12Susu UHT full creamBarang masukINV/2026/12/0412+12.000 mlRp 216.000Rina Wijaya",
    "19 Des, 21.40Biji kopi house blendKoreksiSalah hitung−250 g−Rp 65.000Rina Wijaya",
    "19 Des, 16.02Croissant Cokelat Almond dengan Taburan Gula HalusRefundKembali ke stok+1 pcsRp 14.000Budi Santoso",
    "18 Des, 08.00Aqua 600 mlKoreksiStok awal+48 botolRp 0Rina Wijaya",
  ]);
  await expect(page.getByRole("button", { name: /Tanggal$/ })).toContainText(
    "14–20 Des 2026",
  );
  await expect(page).toHaveTitle("Riwayat stok · Lumio");
  await checkPage();

  await page.getByRole("button", { name: "Muat lebih banyak" }).click();
  await expect(rows).toHaveCount(9);
  await expect(rows.last()).toHaveText(/^14 Des, 10\.00.*KoreksiTumpah/);
  await expect(page.getByText("Semua sudah tampil")).toBeFocused();
});

test.describe("in a browser with another time than the outlet", () => {
  test.use({ timezoneId: "Asia/Makassar" });

  test("the history fits a phone, whatever stands in it and does not come", async ({
    page,
    api,
    checkPage,
  }) => {
    const longest = level(
      product("40", "Sirup".repeat(24), { unit: "botol besar 750 ml" }),
      "1",
    );
    const change = movement(longest, {
      quantityDelta: "-999999999.999",
      totalCostAmount: "-999999999999999.9999",
      reason: "damaged",
      note: "Tumpah".repeat(80),
      occurredAt: "2025-12-20T07:32:00.000Z",
    });
    api.answer("listStockLevels", ok([longest], { total: 1 }));
    api.answer("listStockMovements", [
      ok([change], { hasMore: true, nextCursor: "1" }),
      fail(400, "E-100008"),
    ]);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(historyOfKemang);

    // The time names its zone, and nothing of it is cut.
    const time = page.getByText("20 Des 2025, 14.32 WIB");
    await expect(time).toBeVisible();
    expect(
      await time.evaluate((cell) => cell.scrollWidth <= cell.clientWidth),
    ).toBe(true);
    await page.getByRole("button", { name: "Muat lebih banyak" }).click();
    await expect(page.getByText("Belum bisa dimuat.")).toBeVisible();
    await expect(page.getByRole("rowheader")).toHaveCount(1);
    await checkPage();

    await page.getByRole("combobox", { name: "Item" }).click();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("option")).toHaveCount(2);
    await checkPage();
  });
});

test("the keyboard alone records waste, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(atKemang);
  await page.getByRole("button", { name: `Aksi untuk ${milk.name}` }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Ubah batas menipis" }),
  ).toBeFocused();
  await page.keyboard.type("cat");
  await expect(
    page.getByRole("menuitem", { name: "Catat terbuang" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  const drawer = page.getByRole("dialog", { name: "Catat terbuang" });
  const quantity = drawer.getByRole("textbox", {
    name: "Jumlah terbuang (ml)",
  });
  await expect(quantity).toBeFocused();
  await expect(drawer.getByRole("combobox", { name: "Item" })).toHaveValue(
    milk.name,
  );
  await page.keyboard.type("500");
  await page.keyboard.press(tab);
  await expect(
    drawer.getByRole("radio", { name: "Kedaluwarsa" }),
  ).toBeFocused();
  await page.keyboard.press("Space");
  await expect(
    drawer.getByRole("radio", { name: "Kedaluwarsa" }),
  ).toBeChecked();
  await expect(drawer.getByText("Rp 9.000")).toBeVisible();
  await page.keyboard.press(tab);
  await expect(drawer.getByRole("textbox", { name: /^Catatan/ })).toBeFocused();
  await checkPage();
  // The key that many press after a text saves nothing.
  await page.keyboard.press("Enter");
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  const save = drawer.getByRole("button", { name: "Catat terbuang" });
  await expect(save).toBeFocused();

  api.answer("createWasteEntry", [noConnection, ok(movement(milkLevel))]);
  await page.keyboard.press("Enter");
  await expect(drawer.getByRole("alert")).toContainText(
    "Tidak bisa terhubung ke Lumio.",
  );
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByText("Terbuang tercatat")).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  const [first, second, ...more] = api.requests("createWasteEntry");
  expect(second.body).toEqual(first.body);
  expect(first).toMatchObject({
    path: `/api/outlets/${kemang.id}/waste-entries`,
    body: { itemId: milk.id, quantity: "500", reason: "expired", note: null },
  });
  expect(more).toEqual([]);
});

test("on a phone the waste drawer says at each field what is wrong", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(atKemang);
  await page.getByRole("button", { name: "Catat terbuang" }).click();

  const drawer = page.getByRole("dialog", { name: "Catat terbuang" });
  const item = drawer.getByRole("combobox", { name: "Item" });
  await expect(item).toBeFocused();
  await drawer.getByText("Lainnya").click();
  await drawer.getByRole("button", { name: "Catat terbuang" }).click();

  await expect(item).toBeFocused();
  await expect(drawer.getByText("Pilih item.")).toBeVisible();
  await expect(drawer.getByText("Isi jumlahnya.")).toBeVisible();
  await expect(
    drawer.getByText("Tulis catatan untuk alasan Lainnya."),
  ).toBeVisible();
  await checkPage();
});

test("shows the counts of an outlet and what one has found as the design draws them", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listStockCounts", (url) => {
    const { result, meta } = listCounts(counts, url, 3);
    return ok(result, meta);
  });
  api.answer("getStockCount", ok(weeklyCount));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(countsOfKemang);

  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveText([
    "OpnameHari bisnisDihitung olehSelisih nilai",
    "Opname mingguan6 item · diterapkan 21.1520 Des 2026Rina Wijaya−Rp 41.350",
    "Opname mingguan12 item · diterapkan 21.4013 Des 2026Budi Santoso−Rp 18.200",
    "Opname akhir bulan34 item · diterapkan 22.0530 Nov 2026Rina Wijaya+Rp 6.500",
  ]);
  await expect(page).toHaveTitle("Opname · Lumio");
  await checkPage();
  await page.getByRole("button", { name: "Muat lebih banyak" }).click();
  await expect(rows).toHaveCount(5);

  await page.getByRole("link", { name: "Opname mingguan" }).first().click();
  await expect(rows).toHaveText([
    "ItemTercatatDihitungSelisihNilai selisih",
    "Biji kopi house blendBahan baku · g4.250 g4.100 g−150 g−Rp 39.000",
    "Aqua 600 mlProduk · botol48 botol47 botol−1 botol−Rp 3.500",
    "Gula aren cairBahan baku · ml2.650 ml2.600 ml−50 ml−Rp 2.250",
    "Cup plastik 16 ozBahan baku · pcs476 pcs480 pcs+4 pcs+Rp 3.400",
    "Susu UHT full creamBahan baku · ml13.800 ml13.800 ml0Rp 0",
    "Teh Botol Sosro 450 mlProduk · botol30 botol30 botol0Rp 0",
  ]);
  await expect(page).toHaveTitle("Opname mingguan · Lumio");
  await checkPage();
});

test("on a phone the counts and a result fit, whatever stands in them", async ({
  page,
  api,
  checkPage,
}) => {
  const longest = level(
    product("40", "Sirup".repeat(24), { unit: "botol besar 750 ml" }),
    "-999999999999.999",
    { averageCostAmount: "999999999.9999" },
  );
  const count = stockCount({
    name: "Opname".repeat(16),
    pendingDeviceCount: 1200,
    totalDifferenceCostAmount: "-999999999999999.9999",
    lines: [
      {
        ...countLine(longest, "999999999.999"),
        difference: "-999999999.999",
        differenceCostAmount: "-999999999999999.9999",
      },
    ],
  });
  api.answer("listStockLevels", ok([longest], { total: 1 }));
  api.answer("listStockCounts", ok([count], { hasMore: false }));
  api.answer("getStockCount", ok(count));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(countsOfKemang);

  await expect(page.getByRole("rowheader")).toHaveCount(1);
  await checkPage();
  await page.getByRole("rowheader").getByRole("link").click();
  await expect(page.getByRole("rowheader")).toContainText("Sirup");
  await checkPage();
});

test("counts the shelf as the design draws it, asks, and shows what it found", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listStockLevels", (url) => {
    const { result, meta } = listLevels(shelf, url);
    return ok(result, meta);
  });
  api.answer("listItems", ok([...items, caramel], { total: 8 }));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(newCountAtKemang);
  await page
    .getByRole("textbox", { name: "Nama opname (opsional)" })
    .fill("Opname mingguan");
  for (const { itemName: name, unit, counted } of shelf) {
    await countOf(page, { name, unit }).fill(counted);
  }

  const lines = page.getByRole("listitem").filter({
    has: page.getByRole("textbox"),
  });
  await expect(lines).toHaveText([
    "Biji kopi house blendBahan baku · gTercatat sekarang 4.250 gJumlah dihitungSelisih −150 g",
    "Cup plastik 16 ozBahan baku · pcsTercatat sekarang 476 pcsJumlah dihitungSelisih +4 pcs",
    "Gula aren cairBahan baku · mlTercatat sekarang 2.650 mlJumlah dihitungSelisih −50 ml",
    // This one never came in, and nobody has counted it.
    "Sirup karamelBahan baku · mlTercatat sekarang 0 mlJumlah dihitungSelisih —",
    "Susu UHT full creamBahan baku · mlTercatat sekarang 13.800 mlJumlah dihitungSelisih 0",
    "Aqua 600 mlProduk · botolTercatat sekarang 48 botolJumlah dihitungSelisih −1 botol",
    "Croissant Cokelat Almond dengan Taburan Gula HalusProduk · pcsTercatat sekarang 0 pcsJumlah dihitungSelisih —",
    "Teh Botol Sosro 450 mlProduk · botolTercatat sekarang 30 botolJumlah dihitungSelisih 0",
  ]);
  await expect(page.getByText("6 dari 8 item diisi")).toBeVisible();
  await expect(
    page.getByText("6 item dihitung · 2 item tidak diubah"),
  ).toBeVisible();
  await expect(page.getByText("−Rp 41.350")).toBeVisible();
  await expect(page).toHaveTitle("Stock opname · Lumio");
  await checkPage();

  await page.getByRole("button", { name: "Terapkan opname" }).click();
  const question = page.getByRole("alertdialog", {
    name: "Terapkan opname ke 6 item?",
  });
  await expect(question).toContainText("Selisih −Rp 41.350 dicatat di riwayat");
  await checkPage();
  api.answer("createStockCount", ok(weeklyCount));
  api.answer("getStockCount", ok(weeklyCount));
  await question.getByRole("button", { name: "Terapkan" }).click();

  await expect(page).toHaveURL(
    `/stock/counts/${weeklyCount.id}?outletId=${kemang.id}`,
  );
  await expect(
    page.getByRole("heading", { level: 1, name: "Opname mingguan" }),
  ).toBeFocused();
  expect(api.requests("createStockCount")).toMatchObject([
    {
      path: `/api/outlets/${kemang.id}/stock-counts`,
      body: {
        name: "Opname mingguan",
        lines: [
          { itemId: beans.id, countedQuantity: "4100" },
          { itemId: cup.id, countedQuantity: "480" },
          { itemId: palmSugar.id, countedQuantity: "2600" },
          { itemId: milk.id, countedQuantity: "13800" },
          { itemId: water.id, countedQuantity: "47" },
          { itemId: bottledTea.id, countedQuantity: "30" },
        ],
      },
    },
  ]);
});

test("on a phone a count fits, and shows the line that was refused", async ({
  page,
  api,
  checkPage,
}) => {
  const long = product("40", "Sirup".repeat(24), {
    unit: "botol besar 750 ml",
    isStocked: true,
  });
  const longest = level(long, "-999999999999.999", {
    averageCostAmount: "999999999.9999",
  });
  api.answer("listItems", ok([long, milk], { total: 2 }));
  api.answer("listStockLevels", ok([longest, milkLevel], { total: 2 }));
  api.answer(
    "listOutlets",
    ok([{ ...kemang, name: "Kedai".repeat(20) }, bintaro], { total: 2 }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(newCountAtKemang);
  await countOf(page, milk).fill("1750");
  await countOf(page, long).fill("999999999,999");
  await checkPage();
  const search = page.getByRole("searchbox", { name: "Cari item" });
  await search.fill("susu");
  await expect(countOf(page, long)).toBeHidden();

  api.answer(
    "createStockCount",
    fail(400, "E-220003", { field: "lines.1.countedQuantity" }),
  );
  await page.getByRole("button", { name: "Terapkan opname" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toBeVisible();
  await checkPage();
  await question.getByRole("button", { name: "Terapkan" }).click();

  await expect(question).toBeHidden();
  await expect(search).toHaveValue("");
  await expect(countOf(page, long)).toBeFocused();
  await expect(
    page.getByText("Jumlah ini tidak bisa dicatat. Periksa lagi angkanya."),
  ).toBeInViewport();
  await checkPage();
});

test("the keyboard alone counts the shelf, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("listStockCounts", ok([], { hasMore: false }));
  await page.goto(countsOfKemang);
  // The way to a new count moves from the header into the empty list.
  await expect(page.getByText("Belum ada opname")).toBeVisible();
  await page.getByRole("link", { name: "Mulai opname" }).focus();
  await page.keyboard.press("Enter");
  const title = page.getByRole("heading", { level: 1, name: "Stock opname" });
  await expect(title).toBeFocused();
  await expect(countOf(page, beans)).toBeVisible();
  const apply = page.getByRole("button", { name: "Terapkan opname" });
  for (const next of [
    page.getByRole("link", { name: "Batal" }),
    apply,
    page.getByRole("button", { name: /Outlet$/ }),
    page.getByRole("textbox", { name: "Nama opname (opsional)" }),
    page.getByRole("searchbox", { name: "Cari item" }),
    countOf(page, beans),
  ]) {
    await page.keyboard.press(tab);
    await expect(next).toBeFocused();
  }

  // As in a sheet of numbers. An empty line is passed by.
  await page.keyboard.type("4100");
  await page.keyboard.press("Enter");
  await expect(countOf(page, cup)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(countOf(page, palmSugar)).toBeFocused();
  await page.keyboard.type("620,5");
  await page.keyboard.press("Enter");
  await expect(countOf(page, milk)).toBeFocused();

  api.answer("createStockCount", [noConnection, ok(weeklyCount)]);
  api.answer("getStockCount", ok(weeklyCount));
  const question = page.getByRole("alertdialog", {
    name: "Terapkan opname ke 2 item?",
  });
  const answerYes = async () => {
    await expect(apply).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(question.getByRole("button", { name: "Batal" })).toBeFocused();
    await page.keyboard.press(tab);
    await expect(
      question.getByRole("button", { name: "Terapkan" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
  };
  await apply.focus();
  await answerYes();
  await expect(page.getByRole("alert")).toContainText(
    "Tidak bisa terhubung ke Lumio.",
  );
  await expect(question).toBeHidden();
  await expect(countOf(page, palmSugar)).toHaveValue("620,5");
  await checkPage();
  await answerYes();

  await expect(
    page.getByRole("heading", { level: 1, name: "Opname mingguan" }),
  ).toBeFocused();
  const [lost, repeated, ...more] = api.requests("createStockCount");
  expect(repeated.body).toEqual(lost.body);
  expect(lost.body.lines).toEqual([
    { itemId: beans.id, countedQuantity: "4100" },
    { itemId: palmSugar.id, countedQuantity: "620.5" },
  ]);
  expect(more).toEqual([]);
});
