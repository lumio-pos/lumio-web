import type { Page } from "@playwright/test";
import { kemang, sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { receiptSettings } from "../../src/testing/receipt-settings.ts";
import { session } from "../../src/testing/session.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [kemang, sudirman];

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
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("getOutletReceiptSettings", ({ pathname }) =>
    ok(
      pathname.includes(kemang.id)
        ? receiptSettings(kemang.id, { headerText: "Kemang", footerText: null })
        : receiptSettings(sudirman.id),
    ),
  );
});

const card = (page: Page, name: string) => page.getByRole("region", { name });
const widthOf = async (page: Page, name: string) =>
  (await card(page, name).boundingBox())!.width;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const header = (page: Page) =>
  page.getByRole("textbox", { name: "Teks atas struk" });

test("the example stands beside the form as drawn, and below it on a phone", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/settings/receipt");
  await expect(header(page)).toHaveValue("Kemang");
  expect(await widthOf(page, "Struk dan tiket pesanan")).toBe(560);
  expect(await widthOf(page, "Contoh struk")).toBe(300);
  await checkPage();

  await page.setViewportSize({ width: 320, height: 800 });
  await header(page).fill(
    "instagram.com/kopisenja.jakarta.selatan.kemang.raya",
  );
  await expect.poll(() => widthOf(page, "Contoh struk")).toBe(288);
  expect(await widthOf(page, "Struk dan tiket pesanan")).toBe(288);
  await checkPage();
});

test("a text grows with its lines, and the example has the same ones", async ({
  page,
}) => {
  await page.goto("/settings/receipt");
  const lines = Array.from({ length: 12 }, (_, index) => `Baris ${index + 1}`);
  const heightOf = async () => (await header(page).boundingBox())!.height;
  await expect(header(page)).toHaveValue("Kemang");
  expect(await heightOf()).toBe(96);

  await header(page).fill(lines.join("\n"));

  // Firefox leaves it to the person, who can pull it.
  const doesGrow = await page.evaluate(() =>
    CSS.supports("field-sizing", "content"),
  );
  expect(await heightOf()).toBe(doesGrow ? 216 : 96);
  const printed = card(page, "Contoh struk").getByText("Baris 1");
  expect(await printed.innerText()).toBe(lines.join("\n"));
});

test("the keyboard alone sets what an outlet prints", async ({
  page,
  api,
  tab,
}) => {
  const body = {
    headerText: "Kopi Senja\nKemang",
    footerText: null,
    paperWidth: "mm80",
    orderTicketEnabled: false,
  } as const;
  api.answer(
    "updateOutletReceiptSettings",
    ok(receiptSettings(kemang.id, body)),
  );
  await page.goto("/settings/receipt");

  await header(page).fill("");
  await header(page).pressSequentially("Kopi Senja");
  await page.keyboard.press("Enter");
  await header(page).pressSequentially("Kemang");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("textbox", { name: "Teks bawah struk" }),
  ).toBeFocused();
  await page.keyboard.press(tab);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Kertas lebar" })).toBeChecked();
  await page.keyboard.press(tab);
  await page.keyboard.press("Space");
  await button(page, "Simpan").focus();
  await page.keyboard.press("Enter");

  await expect(
    page.getByText("Pengaturan struk Kopi Senja · Kemang tersimpan"),
  ).toBeVisible();
  expect(api.requests("updateOutletReceiptSettings")).toMatchObject([
    { path: `/api/outlets/${kemang.id}/receipt-settings`, body },
  ]);
});

test("another outlet asks about unsaved text, and keeps the focus", async ({
  page,
}) => {
  await page.goto("/settings/receipt");
  await header(page).fill("Belum disimpan");
  const outlet = page.getByRole("button", { name: /Outlet$/ });
  const chooseSudirman = async () => {
    await outlet.click();
    await page.getByRole("option", { name: "Kopi Senja · Sudirman" }).click();
  };

  await chooseSudirman();
  await button(page, "Lanjut mengisi").click();
  await expect(header(page)).toHaveValue("Belum disimpan");
  await expect(outlet).toContainText("Kopi Senja · Kemang");
  await expect(outlet).toBeFocused();

  await chooseSudirman();
  await button(page, "Buang").click();
  await expect(header(page)).toHaveValue(
    "Kopi Senja · Jl. Jend. Sudirman No. 12",
  );
  await expect(page).toHaveURL(`/settings/receipt?outletId=${sudirman.id}`);
  await expect(outlet).toBeFocused();
});
