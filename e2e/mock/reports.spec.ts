import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { itemSales } from "../../src/testing/home.ts";
import { now } from "../../src/testing/now.ts";
import {
  bintaro,
  denpasar,
  kemang,
  sudirman,
} from "../../src/testing/outlets.ts";
import {
  itemSalesFor,
  itemTotalsFor,
  salesReportFor,
  weekRows,
} from "../../src/testing/reports.ts";
import { salesRow, salesSummary } from "../../src/testing/sales.ts";
import { session } from "../../src/testing/session.ts";
import { fail, ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const outlets = [bintaro, denpasar, kemang, sudirman];
const foreignId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8cff";

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: ["reports.view", "reports.export", "outlets.view"],
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("getSalesSummaryReport", (url) => ok(salesReportFor(url)));
  api.answer("listItemSalesReport", (url) => {
    const { lines, total } = itemSalesFor(url);
    return ok(lines, { total });
  });
  api.answer("listItemSalesTotals", (url) => {
    const { totals, total } = itemTotalsFor(url);
    return ok(totals, { total });
  });
});

const outletField = (page: Page) =>
  page.getByRole("button", { name: /Outlet$/ });
const datesField = (page: Page) =>
  page.getByRole("button", { name: /Tanggal$/ });
const downloadButton = (page: Page) =>
  page.getByRole("button", { name: /Unduh CSV$/ });

test("shows the figures of the design", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/reports");

  await expect(page.getByRole("definition")).toHaveText([
    "Rp 27.585.000",
    "Kotor Rp 27.735.000, refund Rp 150.000",
    "1.057",
    "Rata-rata Rp 26.097 per transaksi",
    "Rp 716.000",
    "Dari 7 hari",
    "Rp 2.521.300",
    "Sudah termasuk di penjualan kotor",
  ]);
  await expect(page.getByRole("rowheader")).toHaveText([
    "Min, 20 DesHari ini, masih berjalan",
    "Sab, 19 Des",
    "Jum, 18 Des",
    "Kam, 17 Des",
    "Rab, 16 Des",
    "Sel, 15 Des",
    "Sen, 14 Des",
    "Total 7 hari",
  ]);
  await expect(page.getByRole("row").last()).toHaveText(
    "Total 7 hari1.057Rp 27.735.000Rp 716.000Rp 150.000Rp 2.521.300Rp 27.585.000",
  );

  await page.getByRole("link", { name: "Per produk" }).click();

  await expect(page).toHaveURL("/reports/items");
  await expect(page.getByRole("rowheader")).toHaveText([
    "Es Kopi Susu Gula Aren",
    "Americano",
    "Nasi Goreng Kampung Telur Mata Sapi",
    "Croissant Cokelat Almond dengan Taburan Gula Halus",
    "Es Teh Leci",
    "Teh Botol Sosro 450 ml",
    "Roti Bakar Cokelat Keju",
    "Aqua 600 ml",
  ]);
  await expect(page.getByRole("row").nth(1)).toHaveText(
    "Es Kopi Susu Gula Aren412Rp 9.064.000Rp 228.000Rp 8.836.000",
  );
});

for (const { path, last } of [
  { path: "/reports", last: "Rp 27.585.000" },
  { path: "/reports/items", last: "Rp 1.068.000" },
]) {
  test(`${path} shows every column in a window of 1280`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(path);
    await expect(page.getByRole("cell", { name: last }).last()).toBeVisible();

    const lastHeader = page.getByRole("columnheader").last();
    await expect(lastHeader).toBeInViewport({ ratio: 1 });
  });

  for (const { width, height } of [
    { width: 1440, height: 1000 },
    { width: 768, height: 1024 },
    { width: 320, height: 640 },
  ]) {
    test(`${path} fits a window ${width} wide`, async ({ page, checkPage }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);

      // On a phone the last column is outside the frame of the table at first.
      const lastCell = page.getByRole("cell", { name: last }).last();
      await expect(lastCell).toBeVisible();
      await checkPage();
      for (const control of [
        page.getByRole("link", { name: "Per produk" }),
        outletField(page),
        datesField(page),
        downloadButton(page),
      ]) {
        await control.scrollIntoViewIfNeeded();
        await expect(control).toBeInViewport({ ratio: 1 });
      }
      await lastCell.scrollIntoViewIfNeeded();
      await expect(lastCell).toBeInViewport({ ratio: 1 });
      await checkPage();
    });
  }
}

test("the figures above the days stay in one line from 1280 on", async ({
  page,
  api,
  checkPage,
}) => {
  const amount = 987_654_321_000;
  const longDay = salesRow(kemang, "2026-12-20", {
    salesCount: 1,
    totalAmount: amount,
    discountAmount: amount,
    taxAmount: amount,
  });
  for (const rows of [weekRows, [longDay]]) {
    api.answer("getSalesSummaryReport", (url) => ok(salesReportFor(url, rows)));
    for (const width of [1280, 1366, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/reports");
      // Each label has its figure and a caption below it.
      const figures = page.getByRole("term").locator("+ dd");
      await expect(figures.first()).toHaveText(/^Rp/);
      await page.evaluate(() => document.fonts.ready);
      const lines = await figures.evaluateAll((all) =>
        all.map((figure) =>
          Math.round(
            figure.clientHeight /
              parseFloat(getComputedStyle(figure).lineHeight),
          ),
        ),
      );
      expect(lines).toEqual([1, 1, 1, 1]);
      await checkPage();
    }
  }
});

test("amounts of eleven digits stay whole on a phone", async ({
  page,
  api,
}) => {
  const name = "Nasi Goreng Kampung Telur Mata Sapi Extra Pedas Level Lima";
  const [amount, whole] = [98_765_432_100, "Rp 98.765.432.100"];
  const totals = {
    salesCount: 1_234_567,
    totalAmount: amount,
    discountAmount: amount,
    refundAmount: amount,
    taxAmount: amount,
  };
  api.answer("getSalesSummaryReport", (url) =>
    ok({
      ...salesReportFor(url, [salesRow(kemang, "2026-12-20", totals)]),
      grandTotals: { ...salesSummary().grandTotals, ...totals },
    }),
  );
  api.answer("listItemSalesTotals", (url) => {
    const items = [itemSales(kemang, name, 1_234_567, amount)];
    return ok(itemTotalsFor(url, items).totals, { total: 1 });
  });
  await page.setViewportSize({ width: 320, height: 640 });

  await page.goto("/reports");
  await expect(page.getByRole("cell", { name: whole })).toHaveCount(8);
  expect(await cutTexts(page)).toEqual([]);

  await page.goto("/reports/items");
  await expect(page.getByRole("rowheader", { name })).toBeVisible();
  // Only the name goes on outside its column. The mouse shows all of it.
  expect(await cutTexts(page)).toEqual([name]);
});

test("money that only passes through fits every window", async ({
  page,
  api,
  checkPage,
}) => {
  const passThroughAmount = 98_765_432_100;
  api.answer("getSalesSummaryReport", (url) =>
    ok(
      salesReportFor(url, [
        salesRow(kemang, "2026-12-19", { passThroughAmount }),
        salesRow(kemang, "2026-12-20", { totalAmount: 5_000 }),
      ]),
    ),
  );
  const items = [
    itemSales(kemang, "Isi saldo", 2, 5_000, { passThroughAmount }),
  ];
  api.answer("listItemSalesReport", ok(items, { total: 1 }));
  api.answer("listItemSalesTotals", (url) =>
    ok(itemTotalsFor(url, items).totals, { total: 1 }),
  );
  for (const width of [320, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/reports");
    const header = page.getByRole("columnheader", { name: "Uang titipan" });
    await expect(header).toBeVisible();
    await checkPage();
    expect(await cutTexts(page), `cut at ${width}`).toEqual([]);

    await page.goto("/reports/items");
    await expect(
      page.getByRole("heading", { name: "Uang titipan per hari" }),
    ).toBeVisible();
    await expect(header).toHaveCount(2);
    await expect(page.getByRole("rowheader")).toHaveCount(2);
    await checkPage();
    expect(await cutTexts(page), `cut at ${width}`).toEqual([]);
  }
});

test("a range with too many days of services keeps the table of its products", async ({
  page,
  api,
  checkPage,
}) => {
  const passThroughAmount = 100_000;
  const items = [
    itemSales(kemang, "Isi saldo", 2, 5_000, { passThroughAmount }),
  ];
  api.answer("listItemSalesTotals", (url) =>
    ok(itemTotalsFor(url, items).totals, { total: 1 }),
  );
  api.answer("listItemSalesReport", ok(items, { total: 4_001 }));
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/reports/items");
    await expect(
      page
        .getByRole("region", { name: "Uang titipan per hari" })
        .getByRole("heading", { name: "Rentang ini terlalu besar" }),
    ).toBeVisible();
    await expect(
      page.getByRole("rowheader", { name: "Isi saldo" }),
    ).toBeVisible();
    await checkPage();
  }
});

test("the gross profit fits every window", async ({ page, api, checkPage }) => {
  const profit = {
    costAmount: "98765432100.5",
    grossProfitAmount: "-98765432100.5",
    uncostedAmount: 98_765_432_100,
  };
  api.answer("getSalesSummaryReport", (url) =>
    ok(salesReportFor(url, [salesRow(kemang, "2026-12-19", profit)])),
  );
  api.answer("listItemSalesTotals", (url) => {
    const items = [itemSales(kemang, "Americano", 2, 5_000, profit)];
    return ok(itemTotalsFor(url, items).totals, { total: 1 });
  });
  for (const width of [320, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/reports", "/reports/items"]) {
      await page.goto(path);
      const header = page.getByRole("columnheader", { name: "Laba kotor" });
      await expect(header).toBeVisible();
      await checkPage();
      expect(await cutTexts(page), `cut at ${width}`).toEqual([]);
    }
  }
});

test("a day with more digits than the total stays whole", async ({
  page,
  api,
}) => {
  const amount = 9_876_543_210_000;
  api.answer("getSalesSummaryReport", (url) =>
    ok(
      salesReportFor(url, [
        salesRow(kemang, "2026-12-19", { totalAmount: amount }),
        salesRow(kemang, "2026-12-20", { refundAmount: amount }),
      ]),
    ),
  );
  await page.goto("/reports");

  const net = page.getByRole("cell", { name: "-Rp 9.876.543.210.000" });
  await expect(net).toBeVisible();
  expect(await cutTexts(page)).toEqual([]);
});

test("the keyboard reaches the tabs, the outlet, the dates and the file", async ({
  page,
  tab,
}) => {
  await page.goto("/reports");
  await expect(page.getByRole("row")).toHaveCount(9);

  await downloadButton(page).focus();
  for (const next of [
    page.getByRole("link", { name: "Penjualan" }),
    page.getByRole("link", { name: "Per produk" }),
    page.getByRole("link", { name: "Kas" }),
    outletField(page),
    datesField(page),
  ]) {
    await page.keyboard.press(tab);
    await expect(next).toBeFocused();
  }

  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Tanggal" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(datesField(page)).toBeFocused();
});

test("the outlet and the dates stay after a reload and in the other tab", async ({
  page,
}) => {
  await page.goto("/tidak-ada");
  // Or WebKit lets the first page break off the next goto.
  await expect(page.getByRole("link", { name: "Ke Beranda" })).toBeVisible();
  await page.goto("/reports");
  await outletField(page).click();
  await page.getByRole("option", { name: kemang.name }).click();
  await expect(outletField(page)).toBeFocused();
  await datesField(page).click();
  await page.getByRole("button", { name: "Bulan ini" }).click();

  const search = `?outletId=${kemang.id}&from=2026-12-01&to=2026-12-20`;
  await expect(page).toHaveURL(`/reports${search}`);
  const total = page.getByRole("row", { name: "Total 20 hari" });
  await expect(total).toContainText("Rp 9.254.000");

  await page.reload();
  await expect(datesField(page)).toContainText("1–20 Des 2026 · 20 hari");
  await expect(outletField(page)).toContainText(kemang.name);

  await page.getByRole("link", { name: "Per produk" }).click();
  await expect(page).toHaveURL(`/reports/items${search}`);
  await expect(page.getByRole("rowheader")).toHaveText([
    "Es Kopi Susu Gula Aren",
    "Americano",
    "Aqua 600 ml",
  ]);
  await page.goBack();
  await expect(total).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/tidak-ada");
});

test.describe("for a person in New York", () => {
  test.use({ timezoneId: "America/New_York" });

  test("the days are those of the outlets", async ({ page, api }) => {
    // Sunday at 00.30 in Bintaro, and Saturday at 12.30 in New York.
    await page.clock.setFixedTime("2026-12-20T00:30:00+07:00");
    api.answer("listOutlets", ok([bintaro, kemang], { total: 2 }));
    await page.goto("/reports");

    await expect(datesField(page)).toContainText("14–20 Des 2026 · 7 hari");
    await expect(page.getByRole("rowheader")).toHaveText([
      /^Min, 20 Des/,
      "Sab, 19 Des",
      "Jum, 18 Des",
      "Kam, 17 Des",
      "Rab, 16 Des",
      "Sel, 15 Des",
      "Sen, 14 Des",
      "Total 7 hari",
    ]);
  });
});

const states = [
  {
    state: "nothing sold",
    path: "/reports",
    heading: "Belum ada penjualan di rentang ini",
    sales: ok(salesSummary()),
  },
  {
    state: "too many products for the browser",
    path: "/reports/items",
    heading: "Rentang ini terlalu besar",
    items: ok([], { total: 4_001 }),
  },
  {
    state: "a report that does not come",
    path: "/reports",
    heading: "Laporan penjualan belum bisa dibuka",
    sales: fail(400, "E-100008"),
  },
  {
    state: "an outlet of somebody else",
    path: `/reports?outletId=${foreignId}`,
    heading: "Kamu tidak punya akses ke outlet ini",
  },
];
for (const { state, path, heading, sales, items } of states) {
  test(`shows ${state} in place of figures`, async ({
    page,
    api,
    checkPage,
  }) => {
    if (sales) api.answer("getSalesSummaryReport", sales);
    if (items) api.answer("listItemSalesTotals", items);

    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expect(page.getByRole("rowheader")).toHaveCount(0);
      await checkPage();
    }
  });
}

const file = "\uFEFFbusinessDate,outletName\r\n2026-12-20,Kopi Senja\r\n";

/** The kit answers as the API does everywhere else, in JSON. */
async function answerFile(page: Page, body: string) {
  await page.route("**/api/reports/*/export?*", (route) =>
    route.fulfill({
      contentType: "text/csv; charset=utf-8",
      headers: {
        "content-disposition":
          'attachment; filename="sales_summary_2026-12-14_2026-12-20.csv"',
      },
      body,
    }),
  );
}

test("the file is saved whole, under the name that the API gives", async ({
  page,
  checkPage,
}) => {
  await answerFile(page, file);
  await page.goto("/reports");
  const downloading = page.waitForEvent("download");

  await downloadButton(page).click();

  const download = await downloading;
  expect(download.suggestedFilename()).toBe(
    "sales_summary_2026-12-14_2026-12-20.csv",
  );
  expect(await readFile(await download.path(), "utf8")).toBe(file);
  await expect(downloadButton(page)).toHaveAccessibleName("Unduh CSV");
  await expect(downloadButton(page)).toBeFocused();
  await checkPage();
});

test("a file that is refused or breaks off is not saved", async ({
  page,
  api,
  checkPage,
}) => {
  let downloads = 0;
  page.on("download", () => downloads++);
  api.answer("exportReport", fail(503, "E-600003", { retryAfterSeconds: 30 }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/reports");

  await downloadButton(page).click();
  await expect(
    page.getByText("Unduhan lain masih berjalan. Coba lagi sebentar lagi."),
  ).toBeVisible();
  await checkPage();

  await answerFile(page, file.slice(0, -10));
  await downloadButton(page).click();
  await expect(page.getByText("Unduhan terputus. Coba lagi.")).toBeVisible();
  await checkPage();
  expect(downloads).toBe(0);
});
