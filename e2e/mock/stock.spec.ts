import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { listProducts, product } from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import {
  items,
  level,
  levels,
  listAlerts,
  listLevels,
  outlets,
} from "../../src/testing/stock.ts";
import { ok } from "./answers.ts";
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
    "ItemDi tanganBatas menipisBiaya rata-rataStatus",
    "Aqua 600 mlProduk · botol48 botol12 botolRp 3.500 / botolAman",
    "Biji kopi house blendBahan baku · g4.250 g2.000 gRp 260 / gAman",
    "Croissant Cokelat Almond dengan Taburan Gula HalusProduk · pcs6 pcs—Rp 14.000 / pcsAman",
    "Cup plastik 16 ozBahan baku · pcs-24 pcs100 pcsRp 850 / pcsMinus",
    "Gula aren cairBahan baku · ml650 ml1.000 mlRp 45 / mlMenipis",
    "Susu UHT full creamBahan baku · ml1.800 ml5.000 mlRp 18 / mlMenipis",
    "Teh Botol Sosro 450 mlProduk · botol30 botol12 botolRp 5.200 / botolAman",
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
