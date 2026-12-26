import type { Locator, Page } from "@playwright/test";
import type { Permission } from "../../src/lib/api/generated/model/index.valibot.ts";
import { budisShift, shiftReport } from "../../src/testing/day-close.ts";
import { barTill } from "../../src/testing/devices.ts";
import {
  closedShifts,
  devices,
  itemSales,
  itemsOfToday,
  stockAlerts,
} from "../../src/testing/home.ts";
import { minutesAgo } from "../../src/testing/now.ts";
import {
  bintaro,
  denpasar,
  kemang,
  sudirman,
} from "../../src/testing/outlets.ts";
import { salesRows, salesSummary } from "../../src/testing/sales.ts";
import { session } from "../../src/testing/session.ts";
import { openShift } from "../../src/testing/shifts.ts";
import { levels, listAlerts, listLevels } from "../../src/testing/stock.ts";
import { fail, held, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [bintaro, denpasar, kemang, sudirman];
const openShifts = [bintaro, denpasar, kemang, kemang, sudirman].map((outlet) =>
  openShift(outlet),
);

const permissions: Permission[] = [
  "reports.view",
  "outlets.view",
  "stock.view",
  "devices.view",
  "shifts.view",
];
const sessionWith = (allowed: Permission[]) =>
  ok(
    session({
      permissions: allowed,
      outletIds: outlets.map((each) => each.id),
    }),
  );

test.beforeEach(async ({ page, api }) => {
  // An hour later than the figures, which carry the time of the server.
  await page.clock.setFixedTime("2026-12-20T15:32:00+07:00");
  await page.setViewportSize({ width: 1440, height: 1000 });
  api.answer("getSession", sessionWith(permissions));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("getSalesSummaryReport", ok(salesSummary({ rows: salesRows })));
  api.answer("listShifts", ({ searchParams }) =>
    ok(searchParams.get("status") === "open" ? openShifts : closedShifts, {
      hasMore: false,
    }),
  );
  api.answer("listStockAlerts", ok(stockAlerts, { total: 3 }));
  api.answer("listDevices", ok(devices, { total: 5 }));
  api.answer("listItemSalesReport", ok(itemsOfToday, { total: 6 }));
});

const chartOf = (page: Page) =>
  page.getByRole("region", { name: "Penjualan bersih 7 hari terakhir" });
const checksOf = (page: Page) =>
  page.getByRole("region", { name: "Perlu dicek" });
const outletsOf = (page: Page) =>
  page.getByRole("table", { name: "Per outlet hari ini" });
const productsOf = (page: Page) =>
  page.getByRole("table", { name: "Terlaris hari ini" });

const lowStock = "2 bahan baku menipisKopi Senja · Kemang";
const negativeStock =
  "1 bahan baku minusCup plastik 16 oz di Kopi Senja · Kemang";
const silentTill = "Kasir B belum sinkron 26 jamKopi Senja · Sudirman";
const cashDifference =
  "Kas shift kurang Rp 20.000Shift Budi Santoso, Kopi Senja · Bintaro";
const checks = [lowStock, negativeStock, silentTill, cashDifference];

const placeOf = async (part: Locator) => (await part.boundingBox())!;

test("shows the figures of the design beside the sales", async ({ page }) => {
  await page.goto("/");

  await expect(checksOf(page).getByRole("listitem")).toHaveText(checks);
  await expect(checksOf(page).getByRole("link")).toHaveText(checks);

  await expect(
    outletsOf(page).getByRole("columnheader", { name: "Sinkron terakhir" }),
  ).toBeVisible();
  await expect(outletsOf(page).getByRole("cell")).toHaveText([
    ...["Rp 1.120.000", "44", "2 menit lalu"],
    ...["Rp 865.000", "31", "1 menit lalu"],
    ...["Rp 1.684.000", "63", "Baru saja"],
    ...["Rp 1.196.000", "48", "26 jam lalu"],
  ]);

  await expect(productsOf(page).getByRole("rowheader")).toHaveText([
    "Es Kopi Susu Gula Aren64 terjual",
    "Americano38 terjual",
    "Nasi Goreng Kampung Telur Mata Sapi21 terjual",
    "Croissant Cokelat Almond dengan Taburan Gula Halus19 terjual",
  ]);
  await expect(productsOf(page).getByRole("cell")).toHaveText([
    "Rp 1.408.000",
    "Rp 684.000",
    "Rp 672.000",
    "Rp 532.000",
  ]);

  // The two columns of the design, 744 and 360 wide.
  expect(await placeOf(chartOf(page))).toMatchObject({ x: 280, width: 744 });
  expect(await placeOf(checksOf(page))).toEqual({
    ...(await placeOf(chartOf(page))),
    x: 1048,
    width: 360,
  });
  expect(await placeOf(outletsOf(page))).toMatchObject({ x: 280, width: 744 });
  expect(await placeOf(productsOf(page))).toEqual({
    ...(await placeOf(outletsOf(page))),
    x: 1048,
    width: 360,
  });
});

for (const { width, height, isOneColumn } of [
  { width: 1440, height: 1000, isOneColumn: false },
  { width: 375, height: 812, isOneColumn: true },
]) {
  test(`fits a window ${width} wide`, async ({ page, checkPage }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(checksOf(page).getByRole("listitem")).toHaveText(checks);
    await expect(productsOf(page).getByRole("rowheader")).toHaveCount(4);
    await expect(page.getByText("Memuat")).toHaveCount(0);
    await checkPage();

    const parts = [chartOf, checksOf, outletsOf, productsOf];
    const tops = [];
    for (const part of parts) tops.push((await placeOf(part(page))).y);
    const [chart, attention, table, products] = tops;
    if (isOneColumn) {
      expect(tops.toSorted((a, b) => a - b)).toEqual(tops);
      expect(new Set(tops).size).toBe(parts.length);
    } else {
      expect(attention).toBe(chart);
      expect(products).toBe(table);
    }

    // On a phone the column is outside the frame of the table at first.
    const lastSync = outletsOf(page).getByText("26 jam lalu");
    await lastSync.scrollIntoViewIfNeeded();
    await expect(lastSync).toBeInViewport({ ratio: 1 });
    await checkPage();
  });
}

test("shows an amount of nine digits in full beside a product", async ({
  page,
  api,
}) => {
  const line = itemSales(kemang, "Es Kopi Susu Gula Aren", 45_000, 999_999_999);
  api.answer("listItemSalesReport", ok([line], { total: 1 }));
  await page.goto("/");
  const amount = productsOf(page).getByText("Rp 999.999.999");
  await expect(amount).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const isCut = await amount.evaluate(
    ({ scrollWidth, clientWidth }) => scrollWidth > clientWidth,
  );
  expect(isCut).toBe(false);
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page, label: string) =>
  page.getByRole("button", { name: new RegExp(`${label}$`) });

test("the stock to check is one press away, in its outlet", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listStockAlerts", (url) => {
    const { result, meta } = listAlerts(levels, url);
    return ok(result, meta);
  });
  api.answer("listStockLevels", (url) => {
    const { result, meta } = listLevels(levels, url);
    return ok(result, meta);
  });
  await page.goto("/");

  await page.getByRole("link", { name: "2 bahan baku menipis" }).press("Enter");

  await expect(title(page)).toHaveText("Stok");
  await expect(title(page)).toBeFocused();
  await expect(field(page, "Outlet")).toContainText(kemang.name);
  await expect(field(page, "Status")).toContainText("Menipis atau minus");
  await expect(page.getByRole("rowheader")).toHaveText([
    /^Cup plastik 16 oz/,
    /^Gula aren cair/,
    /^Susu UHT full cream/,
  ]);
  await checkPage();

  await page.goBack();
  await expect(checksOf(page).getByRole("listitem")).toHaveCount(4);
});

test("a till to check is one press away, and closing it leaves its outlet", async ({
  page,
  api,
}) => {
  const till = { ...barTill, lastSyncAt: minutesAgo(26 * 60) };
  api.answer("listDevices", ok([till], { total: 1 }));
  api.answer("getDevice", ok(till));
  await page.goto("/");

  await page
    .getByRole("link", { name: `${till.name} belum sinkron 26 jam` })
    .press("Enter");

  const details = page.getByRole("dialog", { name: till.name });
  await expect(details).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await expect(page).toHaveURL(`/devices?outletId=${sudirman.id}`);
  await expect(field(page, "Outlet")).toContainText(sudirman.name);
});

test("a shift to check is one press away", async ({ page, api }) => {
  api.answer("listShifts", ({ searchParams }) =>
    ok(searchParams.get("status") === "open" ? openShifts : [budisShift], {
      hasMore: false,
    }),
  );
  api.answer("getShiftReport", ok(shiftReport()));
  await page.goto("/");

  await page
    .getByRole("link", { name: "Kas shift kurang Rp 20.000" })
    .press("Enter");

  await expect(page).toHaveURL(`/reports/shifts/${budisShift.id}`);
  await expect(title(page)).toHaveText("Shift Budi Santoso");
  await expect(title(page)).toBeFocused();
});

test("the best sellers lead to the report of the same day", async ({
  page,
  api,
}) => {
  api.answer("listItemSalesTotals", ok([], { total: 0 }));
  await page.goto("/");

  await page.getByRole("link", { name: "Lihat laporan produk" }).press("Enter");

  await expect(title(page)).toHaveText("Laporan");
  await expect(field(page, "Outlet")).toContainText("Semua outlet");
  await expect(field(page, "Tanggal")).toContainText("20 Des 2026");
  await expect
    .poll(() => api.requests("listItemSalesTotals").at(-1)?.path)
    .toContain("businessDateFrom=2026-12-20&businessDateTo=2026-12-20");
});

for (const { missing, operation, left } of [
  {
    missing: "stock.view",
    operation: "listStockAlerts",
    left: [silentTill, cashDifference],
  },
  {
    missing: "devices.view",
    operation: "listDevices",
    left: [lowStock, negativeStock, cashDifference],
  },
  {
    missing: "shifts.view",
    operation: "listShifts",
    left: [lowStock, negativeStock, silentTill],
  },
] as const) {
  test(`a role without ${missing} sees the rest and asks for nothing of it`, async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer(
      "getSession",
      sessionWith(permissions.filter((permission) => permission !== missing)),
    );
    await page.goto("/");

    await expect(checksOf(page).getByRole("listitem")).toHaveText(left);
    await expect(
      outletsOf(page).getByRole("columnheader", { name: "Sinkron terakhir" }),
    ).toHaveCount(missing === "devices.view" ? 0 : 1);
    await expect(outletsOf(page).getByRole("rowheader").first()).toHaveText(
      missing === "shifts.view"
        ? "Kopi Senja · BintaroWIB"
        : "Kopi Senja · BintaroWIB · 1 shift buka",
    );
    await expect(productsOf(page).getByRole("rowheader")).toHaveCount(4);
    await expect(page.getByText("Memuat")).toHaveCount(0);
    expect(api.requests(operation)).toEqual([]);
    await checkPage();
  });
}

test("without any of the three permissions the chart has the whole width", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("getSession", sessionWith(["reports.view", "outlets.view"]));
  await page.goto("/");

  await expect(productsOf(page).getByRole("rowheader")).toHaveCount(4);
  await expect(checksOf(page)).toHaveCount(0);
  expect(await placeOf(chartOf(page))).toMatchObject({ x: 280, width: 1128 });
  expect(await placeOf(outletsOf(page))).toMatchObject({ width: 744 });
  await checkPage();
});

test("one list that failed leaves the others and can be asked for again", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listDevices", [fail(400, "E-100008")]);
  await page.goto("/");

  await expect(
    checksOf(page).getByText("Sebagian belum bisa dimuat."),
  ).toBeVisible();
  await expect(checksOf(page).getByRole("listitem")).toHaveText([
    lowStock,
    negativeStock,
    cashDifference,
  ]);
  await expect(outletsOf(page).getByRole("cell").nth(2)).toHaveText("–");
  await checkPage();

  const answer = held(ok(devices, { total: 5 }));
  api.answer("listDevices", [answer]);
  const retry = page.getByRole("button", { name: "Coba lagi" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(retry.getByLabel("Memuat")).toBeVisible();
  await expect(retry).toBeFocused();
  await checkPage();
  answer.release();

  await expect(checksOf(page).getByRole("listitem")).toHaveText(checks);
  await expect(outletsOf(page).getByText("26 jam lalu")).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Perlu dicek" }),
  ).toBeFocused();
  expect(api.requests("listStockAlerts")).toHaveLength(1);
});

test("when all lists failed one try asks for all of them", async ({
  page,
  api,
  checkPage,
}) => {
  const failure = fail(400, "E-100008");
  api.answer("listStockAlerts", failure);
  api.answer("listDevices", failure);
  api.answer("listShifts", failure);
  await page.goto("/");

  await expect(
    checksOf(page).getByRole("heading", {
      name: "Daftar ini belum bisa dibuka",
    }),
  ).toBeVisible();
  await expect(productsOf(page).getByRole("rowheader")).toHaveCount(4);
  await checkPage();

  api.answer("listStockAlerts", ok([], { total: 0 }));
  api.answer("listDevices", ok([], { total: 0 }));
  api.answer("listShifts", ok([], { hasMore: false }));
  await page.getByRole("button", { name: "Coba lagi" }).focus();
  await page.keyboard.press("Enter");

  await expect(
    checksOf(page).getByRole("heading", { name: "Tidak ada yang perlu dicek" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Perlu dicek", exact: true }),
  ).toBeFocused();
  await checkPage();
});

test("holds the place of the cards and the column while they load", async ({
  page,
  api,
  checkPage,
}) => {
  // Fewer rows come than the card holds a place for.
  const lists = [
    held(ok([], { total: 0 })),
    held(ok(devices, { total: 5 })),
    held(ok(itemsOfToday, { total: 6 })),
  ] as const;
  api.answer("listStockAlerts", lists[0]);
  api.answer("listDevices", lists[1]);
  api.answer("listItemSalesReport", lists[2]);
  await page.goto("/");

  await expect(outletsOf(page).getByText("Rp 1.196.000")).toBeVisible();
  await expect(page.getByText("Memuat")).toBeAttached();
  await checkPage();
  const parts = [chartOf, checksOf, outletsOf, productsOf];
  const places = [];
  for (const part of parts) places.push(await placeOf(part(page)));

  for (const list of lists) list.release();
  await expect(checksOf(page).getByRole("listitem")).toHaveCount(2);
  await expect(productsOf(page).getByRole("rowheader")).toHaveCount(4);
  await expect(outletsOf(page).getByText("26 jam lalu")).toBeVisible();
  await expect(page.getByText("Memuat")).toHaveCount(0);
  for (const [index, part] of parts.entries()) {
    expect(await placeOf(part(page))).toEqual(places[index]);
  }
});
