import type { Locator, Page } from "@playwright/test";
import type {
  Device,
  Item,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import { planPrice, subscription } from "../../src/testing/billing.ts";
import { frontTill } from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import { kemang } from "../../src/testing/outlets.ts";
import { sari } from "../../src/testing/people.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { americano, billSettings } from "../../src/testing/products.ts";
import { roles } from "../../src/testing/roles.ts";
import { salesRow, salesSummary } from "../../src/testing/sales.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { tenant } from "../../src/testing/tenant.ts";
import { bcaQris, cash } from "../../src/testing/tenders.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const card = (page: Page) =>
  page.getByRole("region", { name: "Siapkan tokomu" });
const step = (page: Page, number: number) =>
  card(page)
    .getByRole("listitem")
    .nth(number - 1);
const button = (page: Page, name: string) =>
  card(page).getByRole("link", { name });
// The only part before the steps that a screen reader skips.
const bar = (page: Page) => card(page).locator("[aria-hidden=true]").first();
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const salesOfToday = (page: Page) =>
  page.getByRole("table", { name: "Per outlet hari ini" });
const placeOf = async (part: Locator) => (await part.boundingBox())!;

// The size that the design draws.
test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(session({ permissions: allPermissions, outletIds: [kemang.id] })),
  );
  // The outlet is there, and the profile and cash are from the sign-up.
  api.answer("listSales", ok([], { hasMore: false }));
  api.answer("listOutlets", ok([kemang], { total: 1 }));
  api.answer("listItems", ok([], { total: 0 }));
  api.answer("listStaff", ok([staff()], { total: 1 }));
  api.answer("listTenders", ok([cash], { total: 1 }));
});

test("shows a new owner the steps as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.goto("/");

  await expect(title(page)).toHaveText("Selamat datang di Lumio, Rina");
  await expect(card(page).getByText("1 dari 5 selesai")).toBeVisible();
  await expect(step(page, 1)).toContainText(
    "Kopi Senja · Kemang sudah dibuat.",
  );
  await expect(card(page).getByRole("link")).toHaveText([
    "Tambah produk",
    "Tambah staf",
    "Atur pembayaran",
    "Hubungkan perangkat",
  ]);
  await expect(page.getByText("Belum ada penjualan")).toHaveCount(4);
  await checkPage();

  expect(await placeOf(card(page))).toEqual({
    x: 280,
    y: 116,
    width: 1128,
    height: 508,
  });
  const picture = card(page).locator("img");
  expect((await placeOf(picture)).width).toBe(420);
  // The panel around it is as high as the steps beside it.
  expect(await placeOf(picture.locator(".."))).toEqual({
    x: 944,
    y: 140,
    width: 440,
    height: 460,
  });
  const fill = bar(page).locator("div");
  expect((await placeOf(bar(page))).width).toBe(400);
  expect((await placeOf(fill)).width).toBe(80);
  // The next step has the large button, in the colour of the bar.
  const next = button(page, "Tambah produk");
  const later = button(page, "Tambah staf");
  expect((await placeOf(next)).height).toBe(48);
  expect((await placeOf(later)).height).toBe(40);
  const colour = await fill.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await expect(next).toHaveCSS("background-color", colour);
  await expect(later).not.toHaveCSS("background-color", colour);
});

test("each button opens the page of its step, and after the last one the sales show", async ({
  page,
  api,
  checkPage,
}) => {
  const outlets = [{ ...kemang, isActive: false }];
  const items: Item[] = [];
  const people = [staff()];
  const tenders = [cash];
  const accepted = [cash];
  const devices: Device[] = [];
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ({ searchParams }) => {
    const found = outlets.filter(
      ({ isActive }) => isActive || !searchParams.has("isActive"),
    );
    return ok(found, { total: found.length });
  });
  api.answer("listItems", () => ok(items, { total: items.length }));
  api.answer("listStaff", () => ok(people, { total: people.length }));
  api.answer("listTenders", () => ok(tenders, { total: tenders.length }));
  api.answer("listDevices", () => ok(devices, { total: devices.length }));
  // For the pages of the steps.
  api.answer("listLegalEntities", ok([], { total: 0 }));
  api.answer("getBillingPlan", ok(planPrice));
  api.answer("getSubscription", ok(subscription()));
  api.answer("listCategories", ok([], { total: 0 }));
  api.answer("listModifierGroups", ok([], { total: 0 }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("listRoles", ok(roles, { total: roles.length }));
  api.answer("listInvitations", ok([], { total: 0 }));
  api.answer("listOutletTenders", () =>
    ok(accepted, { total: accepted.length }),
  );
  await page.goto("/");
  await expect(card(page).getByText("0 dari 5 selesai")).toBeVisible();
  await checkPage();

  for (const [index, { name, url, heading, finish }] of [
    {
      name: "Buat outlet",
      url: "/outlets",
      heading: "Outlet",
      finish: () => outlets.splice(0, 1, kemang),
    },
    {
      name: "Tambah produk",
      url: "/products/new",
      heading: "Tambah produk",
      finish: () => items.push(americano),
    },
    {
      name: "Tambah staf",
      url: "/staff",
      heading: "Staf",
      finish: () => people.push(sari),
    },
    {
      name: "Atur pembayaran",
      url: "/settings/payments",
      heading: "Pengaturan",
      // A new tender counts once an outlet accepts it.
      finish: () => {
        tenders.push(bcaQris);
        accepted.push(bcaQris);
      },
    },
    {
      name: "Hubungkan perangkat",
      url: "/devices",
      heading: "Perangkat",
      finish: () => devices.push(frontTill),
    },
  ].entries()) {
    await expect(card(page).getByText(`${index} dari 5 selesai`)).toBeVisible();
    await expect(step(page, index + 1)).toHaveAttribute("aria-current", "step");
    // Only the first three add something, so only they have a plus.
    await expect(button(page, name).locator("svg")).toHaveCount(
      index < 3 ? 1 : 0,
    );
    await button(page, name).click();
    await expect(page).toHaveURL(url);
    await expect(title(page)).toHaveText(heading);
    await expect(title(page)).toBeFocused();

    finish();
    // Each step takes a while, and the outlets are old by then.
    await page.clock.setFixedTime(now.getTime() + (index + 1) * 6 * 60_000);
    await page.getByRole("link", { name: "Beranda" }).click();
  }

  // The table is there before the page knows how far the business is.
  await expect(salesOfToday(page).getByText("Rp 0")).toBeVisible();
  await expect(title(page)).toHaveText("Selamat sore, Rina");
  await expect(card(page)).toHaveCount(0);
});

test("the first sale brings the sales of today", async ({ page, api }) => {
  await page.goto("/");
  await expect(step(page, 2)).toHaveAttribute("aria-current", "step");
  await page.getByRole("link", { name: "Laporan" }).click();
  await expect(title(page)).toHaveText("Laporan");

  api.answer(
    "getSalesSummaryReport",
    ok(
      salesSummary({
        rows: [
          salesRow(kemang, "2026-12-20", {
            salesCount: 1,
            totalAmount: 22_000,
          }),
        ],
      }),
    ),
  );
  await page.clock.setFixedTime("2026-12-20T14:40:00+07:00");
  await page.getByRole("link", { name: "Beranda" }).click();

  await expect(salesOfToday(page).getByText("Rp 22.000")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("the keyboard goes down the steps", async ({ page, tab }) => {
  await page.goto("/");
  await button(page, "Tambah produk").focus();

  for (const name of [
    "Tambah staf",
    "Atur pembayaran",
    "Hubungkan perangkat",
  ]) {
    await page.keyboard.press(tab);
    await expect(button(page, name)).toBeFocused();
  }
});

test("the bar shows the steps when Windows sets the colours", async ({
  page,
  api,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  await expect(card(page).getByText("1 dari 5 selesai")).toBeVisible();
  const oneDone = await bar(page).screenshot();

  api.answer("listItems", ok([americano], { total: 1 }));
  await page.reload();
  await expect(card(page).getByText("2 dari 5 selesai")).toBeVisible();
  expect(oneDone.equals(await bar(page).screenshot())).toBe(false);
});

for (const { width, hasPicture, isUnderText } of [
  { width: 1280, hasPicture: true, isUnderText: false },
  { width: 1024, hasPicture: false, isUnderText: false },
  { width: 600, hasPicture: false, isUnderText: false },
  { width: 320, hasPicture: false, isUnderText: true },
]) {
  test(`the longest names fit a window ${width} wide`, async ({
    page,
    api,
    checkPage,
  }) => {
    const name = "Kusumowardhani".repeat(8).slice(0, 100);
    api.answer("getTenant", ok(tenant({ name: "Kopi".repeat(25) })));
    api.answer(
      "getSession",
      ok(
        session({
          staffName: name,
          permissions: allPermissions,
          outletIds: [kemang.id],
        }),
      ),
    );
    api.answer("listOutlets", ok([{ ...kemang, name }], { total: 1 }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");

    await expect(title(page)).toHaveText(`Selamat datang di Lumio, ${name}`);
    await expect(step(page, 1)).toContainText(`${name} sudah dibuat.`);
    await expect(card(page).locator("img")).toBeVisible({
      visible: hasPicture,
    });
    const text = await placeOf(
      step(page, 3).getByText("Staf masuk ke kasir dengan PIN."),
    );
    const link = await placeOf(button(page, "Tambah staf"));
    if (isUnderText) {
      expect(link.x).toBe(text.x);
      expect(link.y).toBeGreaterThan(text.y + text.height);
    } else {
      expect(link.x).toBeGreaterThan(text.x + text.width);
    }
    await checkPage();
  });
}
