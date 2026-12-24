import type { Page } from "@playwright/test";
import {
  billSettings,
  outletBillSettings,
} from "../../src/testing/bill-settings.ts";
import { denpasar, kemang, sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [denpasar, kemang, sudirman];

test.beforeEach(({ api }) => {
  api.answer(
    "getSession",
    ok(
      session({
        permissions: allPermissions,
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("getOutletBillSettings", ({ pathname }) => {
    const { id } = outlets.find((each) => pathname.includes(each.id))!;
    return ok(outletBillSettings(id, id === denpasar.id ? "5" : null));
  });
});

// The table in a card is a region of the same name.
const card = (page: Page, name: string) =>
  page.locator("section", { has: page.getByRole("heading", { name }) });
const widthOf = async (page: Page, name: string) =>
  (await card(page, name).boundingBox())!.width;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("the two cards stand side by side as drawn, and below each other on a phone", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/settings/tax");
  await expect(page.getByText("5% · tarif sendiri")).toBeVisible();
  expect(await widthOf(page, "PBJT")).toBe(520);
  expect(await widthOf(page, "Tarif per outlet")).toBe(340);
  await checkPage();

  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => widthOf(page, "Tarif per outlet")).toBe(288);
  expect(await widthOf(page, "PBJT")).toBe(288);
  await checkPage();
});

test("the keyboard alone changes the rate and the way it is counted", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer(
    "updateBillSettings",
    ok(billSettings({ pbjtRate: "8.5", isTaxInclusive: true })),
  );
  await page.goto("/settings/tax");
  await page.getByRole("textbox", { name: "Tarif PBJT (%)" }).fill("8,5");
  await page.keyboard.press(tab);
  await expect(
    page.getByRole("radio", { name: "Ditambahkan di struk" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("radio", { name: "Sudah termasuk di harga" }),
  ).toBeChecked();
  await button(page, "Simpan").focus();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("alertdialog", {
      name: "Ubah jadi pajak sudah termasuk di harga?",
    }),
  ).toBeVisible();
  await expect(button(page, "Batal")).toBeFocused();
  await checkPage();
  await page.keyboard.press(tab);
  await page.keyboard.press("Enter");

  await expect(page.getByText("PBJT tersimpan")).toBeVisible();
  await expect(page.getByText("8,5% · ikut tarif usaha")).toHaveCount(2);
  await expect(button(page, "Simpan")).toBeFocused();
  expect(api.requests("updateBillSettings")).toMatchObject([
    { body: { pbjtRate: "8.5", isTaxInclusive: true } },
  ]);
});

test("an outlet gets a rate of its own", async ({ page, api, checkPage }) => {
  api.answer(
    "updateOutletBillSettings",
    ok(outletBillSettings(kemang.id, "7.5")),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/settings/tax");
  await button(page, "Aksi untuk Kopi Senja · Kemang").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", {
    name: "Tarif PBJT Kopi Senja · Kemang",
  });
  const follows = dialog.getByRole("checkbox", {
    name: "Ikut tarif usaha (10%)",
  });
  const rate = dialog.getByRole("textbox", { name: "Tarif outlet ini (%)" });
  await expect(follows).toBeFocused();
  await expect(rate).toHaveValue("10");
  await checkPage();

  await page.keyboard.press("Space");
  await rate.fill("7,5");
  await page.keyboard.press("Enter");

  await expect(page.getByText("7,5% · tarif sendiri")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Tarif per outlet" }),
  ).toBeFocused();
  expect(api.requests("updateOutletBillSettings")).toMatchObject([
    {
      path: `/api/outlets/${kemang.id}/bill-settings`,
      body: { pbjtRate: "7.5" },
    },
  ]);
});
