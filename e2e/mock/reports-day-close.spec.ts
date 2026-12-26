import type { Page } from "@playwright/test";
import {
  budisShift,
  dayClose,
  nonCashPayments,
  nonCashPaymentsFor,
  openShiftReport,
  sarisShift,
  shiftReport,
  summariesFor,
  tenderTotal,
  weekSummaries,
} from "../../src/testing/day-close.ts";
import { device } from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import { bintaro, denpasar } from "../../src/testing/outlets.ts";
import { salesRow } from "../../src/testing/sales.ts";
import { session } from "../../src/testing/session.ts";
import { salesReportFor } from "../../src/testing/reports.ts";
import { saleSummary, saturdaySales } from "../../src/testing/transactions.ts";
import { fail, ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const dayPath = `/reports/day-close/${bintaro.id}/2026-12-19`;
const openShiftPath = `/reports/shifts/${sarisShift.id}`;
const person = session();

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: [
          "reports.view",
          "day-close-reports.view",
          "shifts.view",
          "shifts.force-close",
          "sales.view",
          "devices.view",
          "outlets.view",
        ],
        outletIds: [bintaro.id, denpasar.id],
      }),
    ),
  );
  api.answer("listOutlets", ok([bintaro, denpasar], { total: 2 }));
  api.answer("listDayCloseReports", (url) => {
    const days = summariesFor(url);
    return ok(days, { total: days.length });
  });
  api.answer("getDayCloseReport", ok(dayClose()));
  api.answer("listDayCloseTenderPayments", (url) => {
    const payments = nonCashPaymentsFor(url);
    return ok(payments, { total: payments.length });
  });
  api.answer("getShiftReport", ({ pathname }) =>
    ok(pathname.includes(sarisShift.id) ? openShiftReport() : shiftReport()),
  );
  api.answer(
    "getDevice",
    ok(device(bintaro, { lastSyncAt: "2026-12-19T14:40:00.000Z" })),
  );
});

test("leads from the days to a payment and to a shift, and back", async ({
  page,
}) => {
  await page.goto("/reports");
  await page.getByRole("link", { name: "Tutup hari" }).click();
  await expect(page.getByRole("rowheader")).toHaveText([
    "Min, 20 DesHari ini · 1 shift masih buka",
    "Sab, 19 Des1 shift buka · Kasir B belum sinkron",
    "Jum, 18 Des",
    "Kam, 17 Des",
    "Rab, 16 Des",
    "Sel, 15 Des",
    "Sen, 14 Des",
  ]);

  // The whole row opens the day.
  await page.getByRole("cell", { name: "Rp 2.624.000" }).click();
  await expect(page).toHaveURL(dayPath);
  const day = page.getByRole("heading", { name: "Sab, 19 Des 2026" });
  await expect(day).toBeFocused();
  await page
    .getByRole("link", { name: "Lihat 45 pembayaran non-tunai" })
    .click();
  await page
    .getByRole("searchbox", { name: "Cari no. referensi" })
    .fill("BCA 1912-883");
  await expect(page.getByRole("rowheader")).toHaveCount(1);
  await expect(page.getByRole("row").last()).toHaveText(
    "18.12BTR-B-000455Transfer bankBCA 1912-883PembayaranRp 96.000",
  );
  await expect(page).toHaveURL(`${dayPath}/non-cash?search=BCA+1912-883`);

  await page.getByRole("link", { name: "Sab, 19 Des 2026" }).click();
  await expect(day).toBeFocused();
  await page.getByRole("link", { name: "Budi Santoso" }).click();
  await expect(
    page.getByRole("heading", { name: "Shift Budi Santoso" }),
  ).toBeFocused();
  await page.goBack();
  await expect(day).toBeVisible();
});

test("a shift leads to its own sales, and back", async ({ page, api }) => {
  const { id: shiftId } = budisShift;
  const itsSale = saleSummary("0402", "07:51", { shiftId });
  api.answer("listSales", ({ searchParams }) =>
    ok(searchParams.get("shiftId") === shiftId ? [itsSale] : saturdaySales, {
      hasMore: false,
    }),
  );
  api.answer("listDevices", ok([], { total: 0 }));
  const { cashBreakdown, tenderTotals } = shiftReport();
  api.answer(
    "getShift",
    ok({ shift: budisShift, cashBreakdown, tenderTotals }),
  );
  await page.goto(`/reports/shifts/${shiftId}`);

  await page.getByRole("link", { name: "Lihat 41 transaksi" }).click();

  await expect(page).toHaveURL(`/reports/transactions?shiftId=${shiftId}`);
  await expect(
    page.getByRole("button", { name: "Shift Budi Santoso" }),
  ).toBeVisible();
  await expect(page.getByRole("rowheader")).toHaveCount(1);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Shift Budi Santoso" }),
  ).toBeVisible();
});

const pages = [
  {
    name: "the list of days",
    path: "/reports/day-close",
    last: (page: Page) => page.getByRole("cell", { name: "Rp 2.005.000" }),
  },
  {
    name: "a day",
    path: dayPath,
    last: (page: Page) => page.getByText("Tertinggal"),
  },
  {
    name: "the list of payments",
    path: `${dayPath}/non-cash`,
    last: (page: Page) => page.getByRole("cell", { name: "Rp 30.000" }),
  },
  {
    name: "an open shift",
    path: openShiftPath,
    last: (page: Page) => page.getByText("Ditutup oleh"),
  },
  {
    name: "a closed shift",
    path: `/reports/shifts/${budisShift.id}`,
    last: (page: Page) => page.getByText("Ditutup oleh"),
  },
];
for (const { name, path, last } of pages) {
  test(`${name} fits every window`, async ({ page, checkPage }) => {
    for (const { width, height } of [
      { width: 1440, height: 1000 },
      { width: 1280, height: 720 },
      { width: 768, height: 1024 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await last(page).scrollIntoViewIfNeeded();
      await expect(last(page)).toBeInViewport({ ratio: 1 });
      await checkPage();
      expect(await cutTexts(page), `cut at ${width}`).toEqual([]);
    }
  });
}

for (const { name, reason } of [
  {
    name: "a long reason",
    reason: "Tablet rusak kena air dan kasir sudah pulang. ".repeat(4).trim(),
  },
  { name: "a reason without a space", reason: "rusak".repeat(40) },
]) {
  test(`${name} of a forced close stands at the right and wraps`, async ({
    page,
    api,
    checkPage,
  }) => {
    const shift = {
      ...budisShift,
      closeSource: "back_office" as const,
      forceCloseNote: reason,
    };
    api.answer("getShiftReport", ok(shiftReport({ shift })));
    const line = page.getByRole("definition").filter({ hasText: reason });
    const above = page
      .getByRole("region", { name: "Ringkasan" })
      .getByRole("definition")
      .first();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/reports/shifts/${budisShift.id}`);
      await line.scrollIntoViewIfNeeded();
      const rightOf = async (part: typeof line) => {
        const { x, width: size } = (await part.boundingBox())!;
        return x + size;
      };
      expect(await rightOf(line)).toBeCloseTo(await rightOf(above), 0);
      expect(await line.evaluate((e) => getComputedStyle(e).textAlign)).toBe(
        "right",
      );
      const term = page.getByRole("term").filter({ hasText: "Alasan" });
      // Beside its name, like the other values.
      expect((await line.boundingBox())!.y).toBe((await term.boundingBox())!.y);
      await checkPage();
      expect(await cutTexts(page), `cut at ${width}`).toEqual([]);
    }
  });
}

test("a day and a shift say why more was received than sold", async ({
  page,
  api,
  checkPage,
}) => {
  const passThroughAmount = 98_765_432_100;
  api.answer("getSalesSummaryReport", (url) =>
    ok(
      salesReportFor(url, [
        salesRow(bintaro, "2026-12-19", {
          totalAmount: 1_207_000,
          passThroughAmount,
        }),
      ]),
    ),
  );
  api.answer("getShiftReport", ok(shiftReport({ passThroughAmount })));
  for (const width of [320, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [dayPath, `/reports/shifts/${budisShift.id}`]) {
      await page.goto(path);
      const card = page.getByRole("region", { name: "Diterima dan penjualan" });
      await expect(card).toContainText("Rp 98.765.432.100");
      await checkPage();
      expect(await cutTexts(page), `cut at ${width}`).toEqual([]);
    }
  }
});

test("the days and the payments show every column in a window of 1280", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const path of ["/reports/day-close", `${dayPath}/non-cash`]) {
    await page.goto(path);
    await expect(page.getByRole("rowheader")).toHaveCount(7);
    await expect(page.getByRole("columnheader").last()).toBeInViewport({
      ratio: 1,
    });
  }
});

test("amounts of eleven digits stay whole on a phone", async ({
  page,
  api,
}) => {
  const [amount, whole] = [98_765_432_100, "Rp 98.765.432.100"];
  const tenderTotals = [
    tenderTotal("cash", 1_234_567, amount * 2, amount),
    tenderTotal("edc_qris", 1_234_567, amount * 2, amount),
  ];
  const cash = {
    openingFloat: amount,
    breakdown: {
      cashSales: amount,
      cashRefunds: amount,
      payIns: amount,
      payOuts: amount,
    },
    expectedCash: amount,
    countedCash: amount,
    cashDifference: -amount,
  };
  const shift = { ...budisShift, ...cash };
  const [movement] = shiftReport().cashMovements;
  const [summary] = weekSummaries;
  const [payment] = nonCashPayments;
  api.answer(
    "listDayCloseReports",
    ok([{ ...summary, tenderTotals, cashDifference: -amount }], { total: 1 }),
  );
  api.answer(
    "getDayCloseReport",
    ok(dayClose({ tenderTotals, cash, shifts: [shift] })),
  );
  api.answer(
    "listDayCloseTenderPayments",
    ok([{ ...payment, kind: "refund", amount }], { total: 1 }),
  );
  api.answer(
    "getShiftReport",
    ok(
      shiftReport({
        shift,
        cashBreakdown: cash.breakdown,
        tenderTotals,
        discountAmount: amount,
        taxAmount: amount,
        cashMovements: [{ ...movement, amount }],
      }),
    ),
  );
  await page.setViewportSize({ width: 320, height: 640 });

  for (const { path, first } of [
    { path: "/reports/day-close", first: `−${whole}` },
    { path: dayPath, first: whole },
    { path: `${dayPath}/non-cash`, first: `−${whole}` },
    { path: `/reports/shifts/${budisShift.id}`, first: whole },
  ]) {
    await page.goto(path);
    await expect(page.getByText(first, { exact: true }).first()).toBeVisible();
    expect(await cutTexts(page), path).toEqual([]);
  }
});

test("long names stay in their columns, and what a cashier typed is never cut", async ({
  page,
  api,
  checkPage,
}) => {
  const name = "Raden Ajeng Kartika Kusumaningtyas Wijayakusuma Hadiningrat";
  const till = "Kasir Lantai Dasar Dekat Pintu Masuk Sebelah Utara";
  const openedBy = { id: budisShift.openedBy.id, name };
  const shift = {
    ...sarisShift,
    openedBy,
    deviceName: till,
    cashDifference: null,
  };
  const note = "Es batu dibeli di pasar karena kiriman pagi terlambat. "
    .repeat(4)
    .slice(0, 199);
  const [movement] = shiftReport().cashMovements;
  const referenceNumber = "2026121911121280".repeat(4);
  const [payment] = nonCashPayments;
  const day = dayClose();
  api.answer(
    "getDayCloseReport",
    ok(
      dayClose({
        shifts: [shift],
        devices: day.devices.map((each) => ({ ...each, deviceName: till })),
      }),
    ),
  );
  api.answer(
    "getShiftReport",
    ok(openShiftReport({ shift, cashMovements: [{ ...movement, note }] })),
  );
  api.answer(
    "listDayCloseTenderPayments",
    ok([{ ...payment, referenceNumber }], { total: 1 }),
  );

  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(dayPath);
    await expect(page.getByRole("link", { name })).toHaveAttribute(
      "title",
      name,
    );
    await checkPage();
    await page.goto(`${dayPath}/non-cash`);
    await expect(page.getByText(referenceNumber)).toBeVisible();
    expect(await cutTexts(page)).toEqual([]);
    await checkPage();
    await page.goto(openShiftPath);
    await expect(
      page.getByRole("heading", { name: `Shift ${name}` }),
    ).toBeVisible();
    // Nobody can point at a cut note on a touch screen to read the rest.
    await expect(page.getByText(note)).toBeVisible();
    expect(await cutTexts(page)).not.toContain(note);
    await page.getByRole("button", { name: "Tutup shift dari sini" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await checkPage();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
});

test("a shift is closed from the office with the keyboard", async ({
  page,
  api,
  tab,
  checkPage,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(openShiftPath);
  const opener = page.getByRole("button", { name: "Tutup shift dari sini" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const count = page.getByLabel("Kas dihitung (opsional)");
  await expect(count).toBeFocused();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(count).toBeFocused();
  await page.keyboard.type("830000");
  await page.keyboard.press(tab);
  await expect(page.getByLabel("Alasan")).toBeFocused();
  await page.keyboard.type("Tablet Kasir B rusak");
  const closed = {
    ...sarisShift,
    status: "closed" as const,
    closedAt: "2026-12-20T07:32:00.000Z",
    closeReceivedAt: "2026-12-20T07:32:00.000Z",
    closedBy: { id: person.staffId, name: "Rina Wijaya" },
    closeSource: "back_office" as const,
    forceCloseNote: "Tablet Kasir B rusak",
    countedCash: 830_000,
    cashDifference: -5_000,
  };
  const { cashBreakdown, tenderTotals } = openShiftReport();
  api.answer("getShiftReport", ok(openShiftReport({ shift: closed })));
  api.answer(
    "forceCloseShift",
    ok({ shift: closed, cashBreakdown, tenderTotals }),
  );
  await page.keyboard.press("Enter");

  await expect(page.getByText("Shift ditutup", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Shift Sari Lestari" }),
  ).toBeFocused();
  await expect(opener).toBeHidden();
  await expect(page.getByText(/ditutup dari back office$/)).toBeVisible();
  await expect(page.getByText("−Rp 5.000")).toBeVisible();
  await expect(page.getByText("Tablet Kasir B rusak")).toBeVisible();
  await checkPage();
  expect(api.requests("forceCloseShift").map(({ body }) => body)).toEqual([
    { countedCash: 830_000, note: "Tablet Kasir B rusak" },
  ]);
});

test("a shift that its till closed meanwhile shows as closed, not as an error", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto(openShiftPath);
  await page.getByRole("button", { name: "Tutup shift dari sini" }).click();
  await page.getByLabel("Alasan").fill("Tablet hilang");
  const closed = {
    ...budisShift,
    id: sarisShift.id,
    openedBy: sarisShift.openedBy,
    closedBy: sarisShift.openedBy,
  };
  const { cashBreakdown, tenderTotals } = openShiftReport();
  api.answer("forceCloseShift", fail(409, "E-150003"));
  api.answer("getShift", ok({ shift: closed, cashBreakdown, tenderTotals }));
  api.answer("getShiftReport", ok(openShiftReport({ shift: closed })));

  await page.getByRole("button", { name: "Tutup shift", exact: true }).click();

  await expect(page.getByText("Shift ini sudah ditutup.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText(/ditutup di tablet$/)).toBeVisible();
  await checkPage();
});

test.describe("for a person in New York", () => {
  test.use({ timezoneId: "America/New_York" });

  test("the day and its hours are those of the outlet", async ({ page }) => {
    // Sunday at 00.30 in Bintaro, and Saturday at 12.30 in New York.
    await page.clock.setFixedTime("2026-12-20T00:30:00+07:00");
    await page.goto("/reports/day-close");
    await expect(page.getByRole("rowheader").first()).toHaveText(
      "Min, 20 DesHari ini · 1 shift masih buka",
    );

    await page.getByRole("link", { name: "Sab, 19 Des" }).click();

    await expect(
      page.getByText(
        "Kopi Senja · Bintaro · hari bisnis 19 Des 00.00 sampai 20 Des 00.00 WIB",
      ),
    ).toBeVisible();
    await expect(page.getByText("07.02–15.10")).toBeVisible();
    await expect(
      page.getByText("Sinkron 19 Des 21.40", { exact: true }),
    ).toBeVisible();
  });
});

for (const { state, path, heading } of [
  {
    state: "a day that has not begun",
    path: dayPath,
    heading: "Hari bisnis ini tidak ditemukan",
  },
  {
    state: "a shift of others",
    path: openShiftPath,
    heading: "Shift ini tidak ditemukan",
  },
  {
    state: "a number that no payment has",
    path: `${dayPath}/non-cash?search=1`,
    heading: "Pembayaran tidak ditemukan",
  },
]) {
  test(`shows ${state}`, async ({ page, api, checkPage }) => {
    if (path === dayPath) {
      api.answer("getDayCloseReport", fail(400, "E-100008"));
    }
    api.answer("getShiftReport", fail(404, "E-150001"));

    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await checkPage();
    }
  });
}
