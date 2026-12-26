import type { Page } from "@playwright/test";
import { now } from "../../src/testing/now.ts";
import { bintaro, denpasar } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  refundsFor,
  refundSummary,
  weekRefunds,
} from "../../src/testing/refunds.ts";
import { session } from "../../src/testing/session.ts";
import { sale } from "../../src/testing/transactions.ts";
import { ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const outlets = [bintaro, denpasar];
const list = "/reports/refunds";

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
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listRefunds", (url) => {
    const { rows, meta } = refundsFor(url);
    return ok(rows, meta);
  });
  api.answer("getSale", ok(sale()));
  api.answer("listStaff", ok([], { total: 0 }));
});

async function choose(page: Page, label: string, option: string) {
  const field = page.getByRole("button", { name: new RegExp(`${label}$`) });
  await field.click();
  await page.getByRole("option", { name: option }).click();
  await expect(field).toHaveText(option);
}

test("leads from a filtered list to a receipt and back", async ({ page }) => {
  await page.goto("/reports/transactions/");
  await page.getByRole("link", { name: "Refund", exact: true }).click();
  await expect(page.getByRole("rowheader")).toHaveCount(weekRefunds.length);
  // The longest choice.
  await choose(page, "Alasan", "Pelanggan mengembalikan");
  await expect(page.getByRole("rowheader")).toHaveCount(1);
  expect(await cutTexts(page)).toEqual([]);
  await choose(page, "Alasan", "Kualitas buruk");
  await choose(page, "Metode", "Kartu di mesin EDC");
  const filtered = `${list}?reason=quality_issue&method=edc_card`;
  await expect(page).toHaveURL(filtered);
  await expect(page.getByRole("row")).toHaveText([
    "WaktuOlehAlasanDibayar lewatJumlahBuka struk",
    /^19 Des, 19\.58 WIBKopi Senja · BintaroRina WijayaKualitas burukKartu di mesin EDC−Rp\s28\.000$/,
  ]);

  // Anywhere on the row.
  await page.getByRole("cell", { name: "Rina Wijaya" }).click();

  await expect(page).toHaveURL(`/reports/transactions/${sale().id}`);
  await page.goBack();
  await expect(page).toHaveURL(filtered);
  await expect(page.getByRole("rowheader")).toHaveCount(1);
});

for (const { width, height } of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
]) {
  test(`everything can be reached in a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(list);

    const last = page.getByRole("cell", { name: /^−Rp\s18\.000$/ });
    await expect(last).toBeVisible();
    await checkPage();
    expect(await cutTexts(page)).toEqual([]);
    const tabs = page.getByRole("navigation", { name: "Bagian laporan" });
    for (const tab of await tabs.getByRole("link").all()) {
      await tab.scrollIntoViewIfNeeded();
      await expect(tab).toBeInViewport({ ratio: 1 });
    }
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });
}

test("a window of 1280 shows every column", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(list);

  await expect(page.getByRole("rowheader")).toHaveCount(weekRefunds.length);
  await expect(page.getByRole("columnheader").last()).toBeInViewport({
    ratio: 1,
  });
});

test("a time of last year with its zone and a long amount are not cut", async ({
  page,
  api,
}) => {
  await page.clock.setFixedTime(new Date("2027-01-04T07:32:00.000Z"));
  await page.setViewportSize({ width: 390, height: 844 });
  const long = refundSummary("0601", "16:30", {
    outletId: denpasar.id,
    totalAmount: 98_765_432_100,
  });
  api.answer("listRefunds", ok([long], { hasMore: false }));

  await page.goto(list);

  await expect(page.getByRole("rowheader")).toHaveText(
    "20 Des 2026, 00.30 WITAKopi Senja · Denpasar",
  );
  expect(await cutTexts(page)).toEqual([]);
});
