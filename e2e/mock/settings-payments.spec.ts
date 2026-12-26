import type { Page } from "@playwright/test";
import { bintaro, kemang, sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { bcaCard, bcaQris, cash, tenders } from "../../src/testing/tenders.ts";
import { fail, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [bintaro, kemang, sudirman];
const owner = session({
  permissions: allPermissions,
  outletIds: outlets.map(({ id }) => id),
});

test.beforeEach(({ api }) => {
  api.answer("getSession", ok(owner));
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listTenders", ok(tenders, { total: tenders.length }));
  api.answer("listOutletTenders", ok([cash, bcaCard, bcaQris], { total: 3 }));
});

// The table in a card is a region of the same name.
const card = (page: Page, name: string) =>
  page.locator("section", { has: page.getByRole("heading", { name }) });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const order = (page: Page) =>
  page.getByRole("list", { name: "Urutan di kasir" }).getByRole("checkbox");
const expectOrder = async (page: Page, names: string[]) => {
  await expect(order(page)).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(order(page).nth(index)).toHaveAccessibleName(name);
  }
};
const widthOf = async (page: Page, name: string) =>
  (await card(page, name).boundingBox())!.width;

test("the two cards stand side by side as drawn, and below each other on a phone", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/settings/payments");
  await expectOrder(page, ["Tunai", "BCA EDC", "QRIS BCA"]);
  expect(await widthOf(page, "Metode bayar")).toBe(520);
  expect(await widthOf(page, "Di outlet")).toBe(340);
  await checkPage();

  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => widthOf(page, "Di outlet")).toBe(288);
  expect(await widthOf(page, "Metode bayar")).toBe(288);
  await checkPage();
});

test("the keyboard alone sets what the till shows, and in which order", async ({
  page,
  api,
}) => {
  api.answer("replaceOutletTenders", ok([bcaQris, cash], { total: 2 }));
  await page.goto("/settings/payments");

  const up = button(page, "Naikkan QRIS BCA");
  await up.focus();
  await page.keyboard.press("Enter");
  await expectOrder(page, ["Tunai", "QRIS BCA", "BCA EDC"]);
  await expect(up).toBeFocused();
  await page.keyboard.press("Enter");
  await expectOrder(page, ["QRIS BCA", "Tunai", "BCA EDC"]);
  await expect(button(page, "Turunkan QRIS BCA")).toBeFocused();

  const box = page.getByRole("checkbox", { name: "BCA EDC" });
  await box.focus();
  await page.keyboard.press("Space");
  await expectOrder(page, ["QRIS BCA", "Tunai"]);
  await expect(box).toBeFocused();
  await expect(box).not.toBeChecked();

  await button(page, "Simpan").focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Metode bayar Kopi Senja · Bintaro tersimpan"),
  ).toBeVisible();
  expect(api.requests("replaceOutletTenders")).toMatchObject([
    {
      path: `/api/outlets/${bintaro.id}/tenders`,
      body: { tenderIds: [bcaQris.id, cash.id] },
    },
  ]);
  await expect(button(page, "Batal")).toHaveCount(0);
});

test("a method that was turned off meanwhile is named above both cards", async ({
  page,
  api,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/settings/payments");
  await button(page, "Naikkan QRIS BCA").click();
  api.answer(
    "listTenders",
    ok(
      tenders.map((each) =>
        each.id === bcaCard.id ? { ...each, isActive: false } : each,
      ),
      { total: tenders.length },
    ),
  );
  api.answer(
    "replaceOutletTenders",
    fail(400, "E-140005", { field: "tenderIds" }),
  );

  await button(page, "Simpan").click();

  const banner = page.getByRole("alert");
  await expect(banner).toContainText(
    "BCA EDC baru saja dinonaktifkan di semua outlet",
  );
  await expectOrder(page, ["Tunai", "QRIS BCA"]);
  await expect(button(page, "Simpan")).toBeFocused();
  const box = (await banner.boundingBox())!;
  expect(box.width).toBe(884);
  const top = (await card(page, "Metode bayar").boundingBox())!.y;
  expect(top - box.y - box.height).toBe(24);
  await checkPage();
});

test("leaving with an order that is not saved asks first", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("textbox", { name: "Nama usaha" })).toBeVisible();
  await page.getByRole("link", { name: "Pembayaran" }).click();
  await button(page, "Naikkan QRIS BCA").click();

  await page.goBack();
  await button(page, "Lanjut mengisi").click();
  await expect(page).toHaveURL("/settings/payments");
  await expectOrder(page, ["Tunai", "QRIS BCA", "BCA EDC"]);

  await page.goBack();
  await button(page, "Buang").click();
  await expect(page).toHaveURL("/settings/business");
});

test("a business that no longer pays sees the order, and why it cannot change it", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer(
    "getSession",
    ok({
      ...owner,
      subscriptionStatus: {
        ...owner.subscriptionStatus,
        state: "read_only",
        sellingAllowed: false,
      },
    }),
  );
  await page.goto("/settings/payments");
  await expectOrder(page, ["Tunai", "BCA EDC", "QRIS BCA"]);
  await checkPage();

  await page.getByRole("checkbox", { name: "Transfer BCA" }).focus();
  // Safari scrolls to it a moment later, which would undo the next line.
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(button(page, "Simpan")).not.toBeInViewport();
  await page.keyboard.press(tab);
  await expect(button(page, "Simpan")).toBeFocused();
  const reason = page.getByRole("tooltip", { includeHidden: true });
  await expect(reason).toHaveText(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await expect(reason).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(button(page, "Naikkan QRIS BCA")).toBeDisabled();
  expect(api.requests("replaceOutletTenders")).toEqual([]);
});
