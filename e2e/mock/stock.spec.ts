import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { listProducts, product } from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import {
  beans,
  items,
  level,
  levels,
  listAlerts,
  listLevels,
  movement,
  outlets,
} from "../../src/testing/stock.ts";
import { noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const atKemang = `/stock?outletId=${kemang.id}`;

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
