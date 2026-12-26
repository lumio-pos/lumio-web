import type { Locator, Page } from "@playwright/test";
import { auditEvents } from "../../src/testing/activity.ts";
import { discounts, happyHour } from "../../src/testing/discounts.ts";
import { now } from "../../src/testing/now.ts";
import { kemang, sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { billSettings, categories } from "../../src/testing/products.ts";
import { receiptSettings } from "../../src/testing/receipt-settings.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [kemang, sudirman];
const outletIds = outlets.map(({ id }) => id);
const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
const blocked = ok(
  session({
    permissions: allPermissions,
    outletIds,
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T02:00:00.000Z",
      suspendedAt: null,
    },
  }),
);

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  await page.setViewportSize({ width: 1440, height: 900 });
  api.answer(
    "getSession",
    ok(session({ permissions: allPermissions, outletIds })),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listStaff", ok([], { total: 0 }));
  api.answer(
    "listAuditEvents",
    ok(auditEvents, { hasMore: true, nextCursor: "2" }),
  );
  // The records behind the entries.
  api.answer("getItem", fail(404, "E-210009"));
  api.answer("getRole", fail(404, "E-130003"));
  api.answer("listDiscounts", ok(discounts, { total: discounts.length }));
  api.answer("getOutletReceiptSettings", ok(receiptSettings(kemang.id)));
});

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const filter = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(` ${name}$`) });

/** Such as "solid 2px", or "none 0px" without a ring. */
const ringOf = (control: Locator) =>
  control.evaluate((element) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(element);
    return outlineStyle === "none" ? "none" : `${outlineStyle} ${outlineWidth}`;
  });

async function boxOf(part: Locator) {
  const box = (await part.boundingBox())!;
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

/** In several steps: React Aria opens no tooltip on the first one it sees. */
async function pointAt(page: Page, control: Locator) {
  const { x, y, width, height } = await boxOf(control);
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
}

test("a filter shows its ring after a choice by keyboard, and none after the mouse", async ({
  page,
}) => {
  await page.goto("/settings/activity");
  const records = filter(page, "Data");
  await records.click();
  await page.getByRole("option", { name: "Staf", exact: true }).click();
  await expect(records).toContainText("Staf");
  await expect(records).toBeFocused();
  expect(await ringOf(records)).toBe("none");

  const dates = filter(page, "Tanggal");
  await dates.click();
  await button(page, "Kemarin").click();
  await expect(dates).toContainText("Sab, 19 Des 2026");
  await expect(dates).toBeFocused();
  expect(await ringOf(dates)).toBe("none");

  await records.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(records).toBeFocused();
  expect(await ringOf(records)).toBe("solid 2px");
});

test("a menu of eight options shows them all, unless the window is low", async ({
  page,
}) => {
  await page.goto("/settings/activity?entityType=staff");
  await filter(page, "Aktivitas").click();
  const options = page.getByRole("option");
  await expect(options).toHaveCount(8);
  await expect(options.last()).toBeInViewport({ ratio: 1 });
  const menu = page.getByRole("listbox");
  expect(
    await menu.evaluate(
      ({ parentElement }) => parentElement!.getBoundingClientRect().height,
    ),
  ).toBe(356);

  await page.setViewportSize({ width: 1440, height: 480 });
  await page.reload();
  await filter(page, "Aktivitas").click();
  await expect(menu).toBeInViewport({ ratio: 1 });
});

test("a question from a menu puts the focus on Batal, with a ring for the keyboard only", async ({
  page,
}) => {
  await page.goto("/discounts");
  const menu = button(page, `Aksi untuk ${happyHour.name}`);
  const cancel = page.getByRole("alertdialog").getByRole("button", {
    name: "Batal",
  });

  await menu.click();
  await page.getByRole("menuitem", { name: "Nonaktifkan" }).click();
  await expect(cancel).toBeFocused();
  expect(await ringOf(cancel)).toBe("none");
  await cancel.click();
  await expect(cancel).toBeHidden();

  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(cancel).toBeFocused();
  expect(await ringOf(cancel)).toBe("solid 2px");
});

test("a link that looks like a button keeps its ring", async ({
  page,
  api,
  tab,
}) => {
  api.answer("listItems", ok([], { total: 0 }));
  api.answer("listCategories", ok(categories, { total: categories.length }));
  api.answer("listModifierGroups", ok([], { total: 0 }));
  api.answer("getBillSettings", ok(billSettings()));
  await page.goto("/products/new");
  const back = page.getByRole("main").getByRole("link", { name: "Batal" });
  await back.focus();
  await page.keyboard.press(tab);
  await page.keyboard.press(`Shift+${tab}`);
  await expect(back).toBeFocused();
  expect(await ringOf(back)).toBe("solid 2px");
});

test("the reason of a locked button stays in its card and covers nothing beside it", async ({
  page,
  api,
}) => {
  api.answer("getSession", blocked);
  const tooltip = page.getByRole("tooltip", { includeHidden: true });

  // High enough for the whole page, because a scroll closes the tooltip.
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.goto("/settings/receipt");
  const save = button(page, "Simpan");
  await pointAt(page, save);
  await expect(tooltip).toHaveText(reason);
  const place = await boxOf(save);
  await expect.poll(async () => (await boxOf(tooltip)).x).toBe(place.x);
  expect((await boxOf(tooltip)).y).toBe(place.bottom + 8);

  // No room below: to the right of the button.
  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);
  await page.setViewportSize({
    width: 1440,
    height: Math.ceil(place.bottom) + 20,
  });
  await pointAt(page, save);
  await expect(tooltip).toHaveText(reason);
  await expect
    .poll(async () => (await boxOf(tooltip)).x)
    .toBeCloseTo((await boxOf(save)).right + 8, 0);
  await expect(tooltip).toBeInViewport({ ratio: 1 });

  // At the top right of a page it ends where the button ends.
  await page.goto("/discounts");
  const create = page.getByRole("main").getByRole("button", {
    name: "Buat diskon",
  });
  await pointAt(page, create);
  await expect(tooltip).toHaveText(reason);
  await expect
    .poll(async () => (await boxOf(tooltip)).right)
    .toBeCloseTo((await boxOf(create)).right, 0);
});

test("the space below the button for more comes with its message", async ({
  page,
  api,
}) => {
  await page.goto("/settings/activity");
  const more = button(page, "Muat lebih banyak");
  const spaceBelow = async (control: Locator) => {
    const block = await boxOf(control.locator(".."));
    return block.bottom - (await boxOf(control)).bottom;
  };
  await expect(more).toBeVisible();
  expect(await spaceBelow(more)).toBe(0);

  api.answer("listAuditEvents", fail(500, "E-100001"));
  await more.click();
  const message = page.getByText("Belum bisa dimuat.");
  await expect(message).toBeVisible();
  const retry = button(page, "Coba lagi");
  expect((await boxOf(message)).y - (await boxOf(retry)).bottom).toBe(8);
});

test("the banner of a drawer stands 24 above the first field", async ({
  page,
  api,
}) => {
  api.answer("createDiscount", fail(403, "E-110011"));
  await page.goto("/discounts");
  await page
    .getByRole("main")
    .getByRole("button", { name: "Buat diskon" })
    .click();
  const drawer = page.getByRole("dialog", { name: "Buat diskon" });
  await drawer.getByRole("textbox", { name: "Nama diskon" }).fill("Promo");
  await drawer.getByRole("textbox", { name: /Besar/ }).fill("10");
  await drawer.getByRole("button", { name: "Buat diskon" }).click();
  const banner = drawer.getByRole("alert");
  await expect(banner).toBeVisible();
  const next = banner.locator("xpath=following-sibling::*[1]");
  expect((await boxOf(next)).y - (await boxOf(banner)).bottom).toBe(24);
});
