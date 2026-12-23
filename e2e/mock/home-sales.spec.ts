import type { Page } from "@playwright/test";
import {
  bintaro,
  denpasar,
  kemang,
  sudirman,
} from "../../src/testing/outlets.ts";
import { salesRows, salesSummary } from "../../src/testing/sales.ts";
import { session } from "../../src/testing/session.ts";
import { openShift } from "../../src/testing/shifts.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, held, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [bintaro, denpasar, kemang, sudirman];
const foreignId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8cff";
const summary = salesSummary({ rows: salesRows });

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime("2026-12-20T15:32:00+07:00");
  api.answer(
    "getSession",
    ok(
      session({
        permissions: [
          "reports.view",
          "outlets.view",
          "staff.view",
          "shifts.view",
        ],
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: 4 }));
  api.answer("getSalesSummaryReport", ok(summary));
  api.answer(
    "listShifts",
    ok(
      [bintaro, denpasar, kemang, kemang, sudirman].map((outlet) =>
        openShift(outlet),
      ),
      { hasMore: false },
    ),
  );
});

const tooltip = (page: Page, text: string) =>
  page.getByText(text, { exact: true });
const outletField = (page: Page) =>
  page.getByRole("button", { name: /Outlet$/ });

async function chooseOutlet(page: Page, name: string) {
  await outletField(page).click();
  await page.getByRole("option", { name }).click();
}

/** With the heights of the bars in the design. */
const days = [
  { day: "Senin, 14 Des", amount: "Rp 3.420.000", height: 96 },
  { day: "Selasa, 15 Des", amount: "Rp 3.180.000", height: 89 },
  { day: "Rabu, 16 Des", amount: "Rp 3.530.000", height: 99 },
  { day: "Kamis, 17 Des", amount: "Rp 3.310.000", height: 93 },
  { day: "Jumat, 18 Des", amount: "Rp 4.030.000", height: 113 },
  { day: "Sabtu, 19 Des", amount: "Rp 5.250.000", height: 147 },
  { day: "Minggu, 20 Des", amount: "Rp 4.865.000", height: 136 },
];

test("shows the figures of the design", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Selamat sore, Rina" }),
  ).toBeVisible();
  // Denpasar has another time than the browser, so the time names its zone.
  await expect(
    page.getByText(
      "Minggu, 20 Des 2026 · Data per 14.32 WIB. Penjualan dari tablet yang belum sinkron belum masuk.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("term")).toHaveText([
    "Penjualan bersih hari ini",
    "Transaksi",
    "Rata-rata per transaksi",
    "Refund",
  ]);
  await expect(page.getByRole("definition")).toHaveText([
    "Rp 4.865.000",
    "Minggu lalu Rp 4.339.980",
    "186",
    "Minggu lalu 171",
    "Rp 26.156",
    "Minggu lalu Rp 25.380",
    "Rp 54.000",
    "Minggu lalu Rp 0",
  ]);

  const chart = page.getByRole("region", {
    name: "Penjualan bersih 7 hari terakhir",
  });
  await expect(chart.getByText("Total Rp 27.585.000")).toBeVisible();
  for (const text of ["0", "2 jt", "4 jt", "6 jt", "Sen 14", "Hari ini"]) {
    await expect(chart.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(chart.getByText("Rp 4,87 jt")).toBeVisible();

  const table = page.getByRole("table", { name: "Per outlet hari ini" });
  await expect(table.getByRole("rowheader")).toHaveText([
    "Kopi Senja · BintaroWIB · 1 shift buka",
    "Kopi Senja · DenpasarWITA · 1 shift buka",
    "Kopi Senja · KemangWIB · 2 shift buka",
    "Kopi Senja · SudirmanWIB · 1 shift buka",
  ]);
  await expect(table.getByRole("cell")).toHaveText([
    "Rp 1.120.000",
    "44",
    "Rp 865.000",
    "31",
    "Rp 1.684.000",
    "63",
    "Rp 1.196.000",
    "48",
  ]);
});

for (const { width, height, tilesInARow } of [
  { width: 1440, height: 1000, tilesInARow: 4 },
  { width: 1280, height: 800, tilesInARow: 4 },
  { width: 1024, height: 768, tilesInARow: 2 },
  { width: 375, height: 812, tilesInARow: 1 },
]) {
  test(`fits a window ${width} wide, tiles in a row: ${tilesInARow}`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByText("Total Rp 27.585.000")).toBeVisible();
    await checkPage();

    const labels = page.getByRole("term");
    const tops = await labels.evaluateAll((terms) =>
      terms.map((term) => term.getBoundingClientRect().top),
    );
    expect(tops.filter((top) => top === tops[0])).toHaveLength(tilesInARow);

    // On a phone the last column of the table is outside its frame at first.
    const lastCell = page.getByRole("cell", { name: "48" });
    await lastCell.scrollIntoViewIfNeeded();
    await expect(lastCell).toBeInViewport({ ratio: 1 });
    await checkPage();
  });
}

test("on a phone the whole names stand beside the whole amounts", async ({
  page,
  api,
}) => {
  api.answer("listShifts", ok([], { hasMore: false }));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const names = page.getByRole("rowheader");
  await expect(names.last()).toContainText("Tidak ada shift buka");
  await names.last().scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);

  const cutTexts = await names
    .locator("div")
    .evaluateAll((lines) =>
      lines
        .filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)
        .map(({ textContent }) => textContent),
    );
  expect(cutTexts).toEqual([]);
  await expect(page.getByRole("cell", { name: "1.196.000" })).toBeInViewport({
    ratio: 1,
  });
});

test("a name that is too long for the menu goes on in a second line", async ({
  page,
  api,
}) => {
  const name = "Kopi Senja · Kelapa Gading Boulevard Raya Blok QJ";
  api.answer("listOutlets", ok([bintaro, { ...kemang, name }], { total: 2 }));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await outletField(page).click();

  const [short, long] = await page
    .getByRole("option")
    .filter({ hasText: "Kopi Senja" })
    .evaluateAll((options) =>
      options.map((option) => ({
        height: option.clientHeight,
        isCut: [...option.children].some(
          ({ scrollWidth, clientWidth }) => scrollWidth > clientWidth,
        ),
      })),
    );
  expect(short).toEqual({ height: 40, isCut: false });
  expect(long.isCut).toBe(false);
  expect(long.height).toBeGreaterThan(short.height);
});

test("a bar shows its amount to the mouse and to the keyboard, one at a time", async ({
  page,
  checkPage,
  tab,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  const bars = page
    .getByRole("region", { name: "Penjualan bersih 7 hari terakhir" })
    .getByRole("button");
  await expect(bars).toHaveCount(days.length);

  for (const [index, { day, amount, height }] of days.entries()) {
    const bar = bars.nth(index);
    await expect(bar).toHaveAccessibleName(`${day}: ${amount}`);
    await bar.hover();
    const shown = tooltip(page, `${day}: ${amount}`);
    await expect(shown).toBeVisible();
    // It stands 8 above the bar, on the line that all of them share.
    const { y, height: tipHeight } = (await shown.boundingBox())!;
    const band = (await bar.boundingBox())!;
    expect(Math.round(band.y + band.height - (y + tipHeight) - 8)).toBe(height);
  }
  await expect(tooltip(page, "Sabtu, 19 Des: Rp 5.250.000")).toBeHidden();
  await expect(page.getByText("Rp 4,87 jt")).toBeHidden();
  await checkPage();
  await page.mouse.move(0, 0);
  await expect(tooltip(page, "Minggu, 20 Des: Rp 4.865.000")).toBeHidden();

  await outletField(page).focus();
  await page.keyboard.press(tab);
  await expect(bars.first()).toBeFocused();
  const monday = tooltip(page, "Senin, 14 Des: Rp 3.420.000");
  const tuesday = tooltip(page, "Selasa, 15 Des: Rp 3.180.000");
  await expect(monday).toBeVisible();
  await page.keyboard.press(tab);
  await expect(monday).toBeHidden();
  await expect(tuesday).toBeVisible();
  await bars.first().hover();
  await expect(monday).toBeVisible();
  await expect(tuesday).toBeHidden();
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("a tap on a bar shows its amount", async ({ page, checkPage }) => {
    await page.goto("/");
    const monday = tooltip(page, "Senin, 14 Des: Rp 3.420.000");
    const today = tooltip(page, "Minggu, 20 Des: Rp 4.865.000");

    await page.getByRole("button", { name: /^Senin/ }).tap();
    await expect(monday).toBeVisible();
    await expect(monday).toBeInViewport({ ratio: 1 });
    await checkPage();

    await page.getByRole("button", { name: /^Minggu, 20/ }).tap();
    await expect(today).toBeVisible();
    await expect(today).toBeInViewport({ ratio: 1 });
    await expect(monday).toBeHidden();
    await checkPage();
  });
});

test("a chosen outlet stays after a reload, and Back leaves the page", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto("/tidak-ada");
  await page.getByRole("link", { name: "Ke Beranda" }).click();
  await expect(page.getByText("Total Rp 27.585.000")).toBeVisible();

  await chooseOutlet(page, kemang.name);
  await expect(page).toHaveURL(`/?outletId=${kemang.id}`);
  await expect(outletField(page)).toBeFocused();
  await expect(outletField(page)).toHaveText(kemang.name);
  await expect(page.getByText("Total Rp 9.244.000")).toBeVisible();
  await expect(page.getByText("Data per 14.32. Penjualan")).toBeVisible();
  await expect(page.getByRole("rowheader")).toHaveCount(1);
  await checkPage();
  await chooseOutlet(page, sudirman.name);
  await expect(page.getByText("Total Rp 7.006.000")).toBeVisible();
  expect(api.requests("getSalesSummaryReport")).toHaveLength(1);

  await page.reload();
  await expect(page.getByText("Total Rp 7.006.000")).toBeVisible();
  await expect(outletField(page)).toHaveText(sudirman.name);

  await page.goBack();
  await expect(page).toHaveURL("/tidak-ada");
});

test("the open menu shows where the keyboard is when Windows sets the colours", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  await expect(outletField(page)).toBeEnabled();

  await outletField(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: bintaro.name })).toBeFocused();
  const menu = page.getByRole("listbox");
  const picture = await menu.screenshot();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: denpasar.name })).toBeFocused();
  expect(picture.equals(await menu.screenshot())).toBe(false);
});

test("an outlet of somebody else shows no figures, and another can be chosen", async ({
  page,
  checkPage,
}) => {
  await page.goto(`/?outletId=${foreignId}`);

  await expect(
    page.getByRole("heading", { name: "Kamu tidak punya akses ke outlet ini" }),
  ).toBeVisible();
  await expect(outletField(page)).toBeEnabled();
  await checkPage();

  await chooseOutlet(page, "Semua outlet");
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Total Rp 27.585.000")).toBeVisible();
});

test("the sales that failed can be asked for again without losing the focus", async ({
  page,
  api,
  checkPage,
}) => {
  const failure = fail(400, "E-100008");
  api.answer("getSalesSummaryReport", [failure]);
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Penjualan belum bisa dibuka" }),
  ).toBeVisible();
  await expect(page.getByRole("term")).toHaveCount(0);
  await expect(page.getByRole("cell").first()).toHaveText("–");
  await checkPage();

  const secondFailure = held(failure);
  api.answer("getSalesSummaryReport", [secondFailure]);
  const retry = page.getByRole("button", { name: "Coba lagi" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(retry.getByLabel("Memuat")).toBeVisible();
  await expect(retry).toBeFocused();
  await checkPage();
  secondFailure.release();
  await expect(retry.getByLabel("Memuat")).toHaveCount(0);
  await expect(retry).toBeFocused();

  api.answer("getSalesSummaryReport", [ok(summary)]);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Total Rp 27.585.000")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Penjualan bersih 7 hari terakhir" }),
  ).toBeFocused();
});

test("without a connection the page says so and opens at the next try", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listOutlets", noConnection);
  await page.goto("/");
  // It asks two more times by itself, after one and after two seconds.
  for (const count of [1, 2]) {
    await expect.poll(() => api.requests("listOutlets")).toHaveLength(count);
    await page.clock.fastForward("00:05");
  }

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Beranda belum bisa dibuka");
  await expect(alert).toContainText(
    "Data belum sampai ke sini. Cek koneksi internet kamu, lalu coba lagi.",
  );
  await expect(outletField(page)).toBeDisabled();
  await checkPage();

  api.answer("listOutlets", ok(outlets, { total: 4 }));
  await page.getByRole("button", { name: "Coba lagi" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Total Rp 27.585.000")).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("without an outlet the page says when sales will show", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("getSession", ok(session({ outletIds: [] })));
  api.answer("listOutlets", ok([], { total: 0 }));
  api.answer("getSalesSummaryReport", ok(salesSummary()));
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Belum ada outlet" }),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  await expect(page.getByText("Rp", { exact: false })).toHaveCount(0);
  await checkPage();
});

test("holds the place of the figures while they load", async ({
  page,
  api,
  checkPage,
}) => {
  const list = held(ok(outlets, { total: 4 }));
  const sales = held(ok(summary));
  api.answer("listOutlets", list);
  api.answer("getSalesSummaryReport", sales);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");

  await expect(page.getByText("Memuat")).toBeAttached();
  await checkPage();
  const table = page.getByRole("table", { name: "Per outlet hari ini" });
  const place = await table.boundingBox();
  list.release();
  await expect(page.getByRole("rowheader")).toHaveCount(4);
  await checkPage();
  sales.release();
  await expect(page.getByText("Total Rp 27.585.000")).toBeVisible();
  await expect(page.getByText("Memuat")).toHaveCount(0);
  expect(await table.boundingBox()).toEqual(place);
});

test("on a phone the chart is as high while it loads", async ({
  page,
  api,
}) => {
  const sales = held(ok(summary));
  api.answer("getSalesSummaryReport", sales);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const chart = page.getByRole("region", {
    name: "Penjualan bersih 7 hari terakhir",
  });
  await expect(chart).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loading = await chart.boundingBox();

  sales.release();
  await expect(chart.getByText("Total Rp 27.585.000")).toBeVisible();
  const loaded = await chart.boundingBox();
  expect(loaded!.height).toBe(loading!.height);
});
