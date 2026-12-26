import type { Page } from "@playwright/test";
import {
  auditEvent,
  auditEvents,
  listEvents,
  priceChange,
} from "../../src/testing/activity.ts";
import { tills } from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import { kemang, sudirman } from "../../src/testing/outlets.ts";
import { everybody, listed } from "../../src/testing/people.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { milkCoffee } from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { beans, milk } from "../../src/testing/stock.ts";
import { fail, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const address = "/settings/activity";
const outlets = [kemang, sudirman];
const items = [milkCoffee, milk, beans];

// Not in the log that the design draws.
const receiptChange = auditEvent("receipt_settings.update", {
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9511",
  at: "2026-12-19T09:00:00.000Z",
  entityId: kemang.id,
  before: { headerText: "Kopi Senja Kemang", paperWidth: "mm58" },
  after: {
    headerText: "Kopi Senja\ninstagram.com/kopisenja.jakarta.selatan",
    paperWidth: "mm80",
  },
});
const older = auditEvent("shift.open", {
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9512",
  at: "2026-12-18T01:00:00.000Z",
});
const events = [...auditEvents, receiptChange, older];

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
  api.answer("listDevices", ok(tills, { total: tills.length }));
  api.answer("listStaff", ({ searchParams }) => {
    const { rows, total } = listed(everybody, searchParams);
    return ok(rows, { total });
  });
  api.answer("getItem", ({ pathname }) => {
    const item = items.find(({ id }) => pathname.endsWith(id));
    return item ? ok(item) : fail(404, "E-210009");
  });
  api.answer("getRole", fail(404, "E-130003"));
  api.answer("listAuditEvents", ({ searchParams }) => {
    // Smaller parts than the page asks for, so that there is a second one.
    const asked = new URLSearchParams(searchParams);
    asked.set("limit", "10");
    const { result, meta } = listEvents(events, asked);
    return ok(result, meta);
  });
});

const priceRow = (page: Page) =>
  page.getByRole("link", { name: /mengubah harga Es Kopi Susu/ });
const rowLinks = (page: Page) =>
  page.getByRole("table", { name: "Riwayat aktivitas" }).getByRole("link");
const filter = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(` ${name}$`) });

test("the log stands as drawn, and on a phone the table scrolls and not the page", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(address);
  await expect(priceRow(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Muat lebih banyak" }),
  ).toBeVisible();
  const leftOf = async (name: string) =>
    (await page.getByRole("columnheader", { name }).boundingBox())!.x;
  expect(await leftOf("Waktu")).toBe(524);
  expect(await leftOf("Lewat")).toBe(1186);
  const boxOf = async (name: string) => {
    const { x, width, height } = (await filter(page, name).boundingBox())!;
    return { x, width, height };
  };
  expect(await boxOf("Tanggal")).toEqual({ x: 524, width: 190, height: 40 });
  expect(await boxOf("Data")).toEqual({ x: 908, width: 150, height: 40 });
  expect(await boxOf("Aktivitas")).toEqual({ x: 1070, width: 180, height: 40 });
  await checkPage();

  await page.setViewportSize({ width: 320, height: 800 });
  await checkPage();
});

test("the details of an entry fit beside the list and on a phone", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${address}?eventId=${receiptChange.id}`);
  const drawer = page.getByRole("dialog", { name: "Mengubah struk outlet" });
  const text = drawer.getByText("instagram.com/kopisenja");
  await expect(text).toBeVisible();
  expect((await drawer.boundingBox())!.width).toBe(480);
  // A line of its own, as on the receipt.
  expect(await text.innerText()).toBe(receiptChange.after!.headerText);
  await checkPage();

  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(async () => (await drawer.boundingBox())!.width).toBe(320);
  await checkPage();
});

test("the keyboard alone reads an entry and is back at its row", async ({
  page,
}) => {
  await page.goto(address);
  await priceRow(page).focus();
  await page.keyboard.press("Enter");

  const drawer = page.getByRole("dialog", { name: "Harga jual diubah" });
  await expect(drawer).toBeFocused();
  await expect(page).toHaveURL(`${address}?eventId=${priceChange.id}`);
  await page.keyboard.press("Escape");

  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(address);
  await expect(priceRow(page)).toBeFocused();
});

test("the filters are in the address and stay after a reload", async ({
  page,
  api,
}) => {
  await page.goto(address);
  await expect(priceRow(page)).toBeVisible();

  await filter(page, "Data").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Staf");
  await page.keyboard.press("Enter");
  await expect(filter(page, "Data")).toContainText("Staf");
  await filter(page, "Aktivitas").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Mengatur PIN");
  await page.keyboard.press("Enter");
  await expect(rowLinks(page)).toHaveCount(1);

  await page.reload();
  await expect(rowLinks(page)).toHaveCount(1);
  await expect(page).toHaveURL(`${address}?action=staff.pin_set`);
  await expect(filter(page, "Data")).toContainText("Staf");
  await expect(filter(page, "Aktivitas")).toContainText("Mengatur PIN");
  expect(api.requests("listAuditEvents").at(-1)?.path).toBe(
    "/api/audit-events?action=staff.pin_set&limit=50",
  );
});

test("the log without sales stays after a reload and for the older entries", async ({
  page,
  api,
  checkPage,
}) => {
  // The sale is in the first part, and those without it need a second one too.
  api.answer("listAuditEvents", ({ searchParams }) => {
    const asked = new URLSearchParams(searchParams);
    asked.set("limit", "8");
    const { result, meta } = listEvents(events, asked);
    return ok(result, meta);
  });
  const sales = page.getByRole("link", { name: /mencatat penjualan/ });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(address);
  await expect(sales).toHaveCount(1);
  await filter(page, "Aktivitas").click();
  await expect(page.getByRole("option").nth(1)).toHaveText("Tanpa penjualan");
  await checkPage();
  await page.getByRole("option").nth(1).click();
  await expect(sales).toHaveCount(0);

  await page.reload();
  await expect(filter(page, "Aktivitas")).toContainText("Tanpa penjualan");
  await expect(page).toHaveURL(`${address}?excludeAction=sale.create`);
  await page.getByRole("button", { name: "Muat lebih banyak" }).click();
  await expect(rowLinks(page)).toHaveCount(events.length - 1);
  await expect(sales).toHaveCount(0);
  expect(api.requests("listAuditEvents").at(-1)?.path).toContain(
    "excludeAction=sale.create",
  );
  await checkPage();
});

test("the history of a record is one step from the list, and Back returns", async ({
  page,
}) => {
  await page.goto(address);
  await priceRow(page).click();
  await page.getByRole("button", { name: "Lihat semua riwayatnya" }).click();

  await expect(rowLinks(page)).toHaveCount(1);
  await expect(filter(page, "Data")).toContainText("Es Kopi Susu Gula Aren");
  await expect(
    page.getByRole("heading", { name: "Riwayat aktivitas" }),
  ).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(address);
  await expect(rowLinks(page)).toHaveCount(10);
});
