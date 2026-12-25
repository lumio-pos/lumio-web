import {
  cashRecord,
  cashRecordsFor,
  cashSummaryFor,
  weekCash,
} from "../../src/testing/cash.ts";
import { now } from "../../src/testing/now.ts";
import { bintaro, denpasar } from "../../src/testing/outlets.ts";
import { session } from "../../src/testing/session.ts";
import { ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const outlets = [bintaro, denpasar];
const summary = "/reports/cash";
const records = `${summary}?from=2026-12-14&to=2026-12-20&reason=expense`;

/** The largest amounts and a note as long as the till allows. */
const longRecords = [
  ...weekCash,
  cashRecord(20, {
    businessDate: "2026-12-20",
    createdAt: "2026-12-20T05:00:00.000Z",
    amount: 9_999_999_999,
    note: "Bayar listrik dan air ".repeat(9).trim(),
  }),
];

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
  api.answer("getCashSummaryReport", (url) =>
    ok(cashSummaryFor(url, longRecords)),
  );
  api.answer("listCashMovementReport", (url) => {
    const { rows, total } = cashRecordsFor(url, longRecords);
    return ok(rows, { total });
  });
});

test("leads from the reports to the records of a reason and back", async ({
  page,
}) => {
  await page.goto("/reports");
  await page.getByRole("link", { name: "Kas", exact: true }).click();
  await expect(page).toHaveURL(summary);
  await expect(page.getByRole("rowheader")).toHaveText([
    "Biaya toko6 catatan",
    "Setor ke bank1 catatan",
    "Tambah uang kembalian1 catatan",
    "Tanpa alasan1 catatan",
    "Total9 catatan",
  ]);

  // Anywhere on the row.
  await page.getByRole("cell", { name: "Rp 1.500.000", exact: true }).click();

  await expect(page).toHaveURL(
    `${summary}?from=2026-12-14&to=2026-12-20&reason=bank_deposit`,
  );
  await expect(page.getByRole("row").nth(1)).toContainText("Setoran BCA");
  await page.reload();
  await expect(page.getByRole("row").nth(1)).toContainText("Setoran BCA");

  await page.goBack();
  await expect(page).toHaveURL(summary);
  await expect(page.getByRole("rowheader")).toHaveCount(5);
});

for (const { path, last } of [
  { path: summary, last: "Total9 catatan" },
  { path: records, last: "16 Des, 11.20 WIB" },
]) {
  for (const { width, height } of [
    { width: 1440, height: 1000 },
    { width: 768, height: 1024 },
    { width: 320, height: 640 },
  ]) {
    test(`${path} fits a window ${width} wide`, async ({ page, checkPage }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);

      await expect(page.getByRole("rowheader").last()).toHaveText(last);
      await checkPage();
      expect(await cutTexts(page)).toEqual([]);
    });
  }
}

test("a time of last year with its zone is not cut", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-04T07:32:00.000Z"));
  await page.goto(records);

  await expect(page.getByRole("rowheader").nth(2)).toHaveText(
    "19 Des 2026, 00.30 WITAHari bisnis 18 Des",
  );
  expect(await cutTexts(page)).toEqual([]);
});

test("amounts of eleven digits stay whole on a phone", async ({
  page,
  api,
}) => {
  const [amount, whole] = [98_765_432_100, "Rp 98.765.432.100"];
  const day = { businessDate: "2026-12-20", amount };
  const rows = [
    cashRecord(1, day),
    cashRecord(2, { ...day, kind: "pay_in", reason: "float_added" }),
    cashRecord(3, { ...day, reason: "bank_deposit" }),
  ];
  api.answer("getCashSummaryReport", (url) => ok(cashSummaryFor(url, rows)));
  api.answer("listCashMovementReport", ok(rows, { total: rows.length }));
  await page.setViewportSize({ width: 320, height: 640 });

  await page.goto(summary);
  // Of two reasons and of the total.
  await expect(page.getByRole("cell", { name: `-${whole}` })).toHaveCount(3);
  expect(await cutTexts(page)).toEqual([]);

  await page.goto(records);
  await expect(page.getByRole("cell", { name: `+${whole}` })).toBeVisible();
  expect(await cutTexts(page)).toEqual([]);
});
