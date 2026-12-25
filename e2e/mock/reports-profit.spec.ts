import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import {
  profitReportFor,
  profitRow,
  profitWeek,
} from "../../src/testing/profit.ts";
import { session } from "../../src/testing/session.ts";
import { ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const outlets = [bintaro, kemang];
const path = "/reports/profit?from=2026-12-18&to=2026-12-20";

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: [
          "reports.view",
          "outlets.view",
          "costs.view",
          "expenses.manage",
        ],
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("getProfitReport", (url) => ok(profitReportFor(url)));
});

for (const width of [1440, 768, 320]) {
  test(`shows the profit of each day in a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);

    await expect(page.getByRole("row").last()).toHaveText(
      "Total 3 hariRp 12.830.000Rp 5.132.001Rp 7.697.999Rp 125.000Rp 4.850.000Rp 2.722.999",
    );
    const last = page.getByRole("cell", { name: "Rp 2.722.999" });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await checkPage();
  });
}

test("every column fits a window of 1280 when each cost is known", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(path);
  await expect(
    page.getByRole("rowheader", { name: "Total 3 hari" }),
  ).toBeVisible();

  await expect(
    page.getByRole("columnheader", { name: "Laba bersih" }),
  ).toBeInViewport({ ratio: 1 });
});

test("tens of millions a day and a loss as large fit a window of 1280", async ({
  page,
  api,
}) => {
  const day = {
    netSalesExcludingTaxAmount: 38_500_000,
    costAmount: "15400000",
  };
  const rows = [
    profitRow("2026-12-18", { ...day, enteredExpenseAmount: 95_000_000 }),
    profitRow("2026-12-19", { ...day, drawerExpenseAmount: 850_000 }),
    profitRow("2026-12-20", day),
  ];
  api.answer("getProfitReport", (url) => ok(profitReportFor(url, rows)));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(path);
  await expect(page.getByRole("row").last()).toHaveText(
    "Total 3 hariRp 115.500.000Rp 46.200.000Rp 69.300.000Rp 850.000Rp 95.000.000-Rp 26.550.000",
  );

  await expect(
    page.getByRole("columnheader", { name: "Laba bersih" }),
  ).toBeInViewport({ ratio: 1 });
  expect(await cutTexts(page)).toEqual([]);
});

test("amounts of eleven digits stay whole on a phone", async ({
  page,
  api,
}) => {
  const amount = 98_765_432_100;
  const rows = [
    profitRow("2026-12-20", {
      netSalesExcludingTaxAmount: amount,
      uncostedAmount: amount,
      costAmount: String(amount),
      drawerExpenseAmount: amount,
      enteredExpenseAmount: amount,
    }),
  ];
  api.answer("getProfitReport", (url) => ok(profitReportFor(url, rows)));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(path);

  // On the day and in the total.
  await expect(
    page.getByRole("cell", { name: "-Rp 98.765.432.100" }),
  ).toHaveCount(2);
  await expect(page.getByText("-Rp 296.296.296.300").last()).toBeVisible();
  expect(await cutTexts(page)).toEqual([]);
});

test("a sale without a known cost stands beside the profit", async ({
  page,
  api,
  checkPage,
}) => {
  const rows = [
    ...profitWeek.slice(0, 2),
    profitRow("2026-12-20", {
      netSalesExcludingTaxAmount: 4_420_000,
      uncostedAmount: 640_000,
      costAmount: "1512000",
    }),
  ];
  api.answer("getProfitReport", (url) => ok(profitReportFor(url, rows)));

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await expect(page.getByText("Laba belum lengkap")).toBeVisible();
    await expect(
      page.getByRole("columnheader", { name: "Tanpa data modal" }),
    ).toBeAttached();
    await checkPage();
  }
});
