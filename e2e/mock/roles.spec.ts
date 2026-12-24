import type { Page } from "@playwright/test";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  holders,
  ownerRole,
  rina,
  roles,
  seniorCashierRole,
  yoga,
} from "../../src/testing/roles.ts";
import { session } from "../../src/testing/session.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const owner = session({
  staffId: rina.id,
  role: { id: ownerRole.id, name: ownerRole.name },
  permissions: allPermissions,
});
const seniorPage = `/roles/${seniorCashierRole.id}`;

test.beforeEach(({ api }) => {
  api.answer("getSession", ok(owner));
  api.answer("getStaff", ok(rina));
  api.answer("listRoles", ok(roles, { total: roles.length }));
  api.answer("listStaff", ok(holders, { total: holders.length }));
  api.answer("getRole", ok(ownerRole));
});

const title = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const menuButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Aksi untuk ${name}` });
const area = (page: Page, name: string) =>
  page.getByRole("region", { name: "Izin" }).getByRole("button", { name });
const scrollTop = (page: Page) => page.evaluate(() => window.scrollY);

test("a role opens from its row, and Back returns to the same place", async ({
  page,
  checkPage,
}) => {
  // So low that the last role is below the fold.
  await page.setViewportSize({ width: 1440, height: 400 });
  await page.goto("/roles");
  const cell = page.getByRole("cell", { name: "8 izin" });
  await expect(cell).toBeAttached();
  await checkPage();
  // The row above the table is as high as one with a filter.
  expect((await page.getByRole("table").boundingBox())!.y).toBe(180);

  await cell.scrollIntoViewIfNeeded();
  const place = await scrollTop(page);
  expect(place).toBeGreaterThan(0);
  await cell.click();
  await expect(page).toHaveURL(seniorPage);
  await expect(title(page, "Kasir senior")).toBeFocused();
  await expect.poll(() => scrollTop(page)).toBe(0);
  await checkPage();

  await page.goBack();
  await expect(cell).toBeInViewport({ ratio: 1 });
  await expect.poll(() => scrollTop(page)).toBe(place);
});

test("the keyboard opens a role, and the back link its list", async ({
  page,
}) => {
  await page.goto("/roles");
  const link = page.getByRole("link", { name: /^Kasir senior/ });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(title(page, "Kasir senior")).toBeFocused();

  await page.getByRole("main").getByRole("link", { name: "Peran" }).click();
  await expect(page).toHaveURL("/roles");
  await expect(title(page, "Peran")).toBeFocused();

  // The menu stands on the row, which must not take the press on it.
  await menuButton(page, "Kasir senior").click();
  const view = page.getByRole("menuitem", { name: "Lihat izin" });
  await expect(view).toBeVisible();
  await expect(page).toHaveURL("/roles");
  await view.click();
  await expect(page).toHaveURL(seniorPage);
});

for (const width of [1440, 320]) {
  test(`the menu says why a role cannot be changed, ${width} wide`, async ({
    page,
    api,
    checkPage,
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
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/roles");
    await menuButton(page, "Kasir senior").click();
    const edit = page.getByRole("menuitem", { name: "Ubah izin" });

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(edit).toBeFocused();
    const reason = page.getByRole("tooltip", { includeHidden: true });
    await expect(reason).toHaveText(
      "Langganan berhenti. Bayar tagihan untuk mengubah data.",
    );
    await expect(reason).toBeInViewport({ ratio: 1 });
    await checkPage();

    // Playwright waits for an item that can be used.
    await edit.click({ force: true });
    await page.keyboard.press("Enter");
    await expect(edit).toBeVisible();
    await expect(page).toHaveURL("/roles");
  });
}

test("the list of areas leads to a card and follows the page", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/roles/${ownerRole.id}`);
  const selected = page.locator("button[aria-current=true]");
  await expect(selected).toHaveText("Di kasir6 dari 6");

  await area(page, "Produk dan stok").click();
  const products = page.getByRole("region", { name: "Produk dan stok" });
  await expect(products.getByRole("heading")).toBeFocused();
  await expect(selected).toHaveText("Produk dan stok6 dari 6");
  expect((await products.boundingBox())!.y).toBe(24);
  await checkPage();

  // The page ends before the last card is at the top.
  await area(page, "Outlet dan usaha").click();
  await expect(selected).toHaveText("Outlet dan usaha5 dari 5");
  await expect(
    page.getByRole("region", { name: "Outlet dan usaha" }),
  ).toBeInViewport({ ratio: 1 });

  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, -5000);
  await expect(selected).toHaveText("Di kasir6 dari 6");
});

test("the list of areas stays in sight beside many names", async ({
  page,
  api,
}) => {
  const people = Array.from({ length: 150 }, (_, index) => ({
    ...rina,
    name: `Rina Wijaya ${index + 1}`,
  }));
  api.answer("listStaff", ok(people, { total: people.length }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/roles/${ownerRole.id}`);
  const names = page.getByRole("region", { name: "Dipegang" });
  await expect(names).toContainText("Rina Wijaya 150.");

  for (const part of [0.5, 0.75, 1]) {
    await page.evaluate(
      (to) => window.scrollTo(0, to * document.body.scrollHeight),
      part,
    );
    await expect(page.getByRole("region", { name: "Izin" })).toBeInViewport({
      ratio: 1,
    });
    // Nothing lies above it.
    await area(page, "Di kasir").click({ trial: true });
  }
});

test("the search leaves the cards that fit, and its button brings all back", async ({
  page,
  checkPage,
}) => {
  await page.goto(`/roles/${ownerRole.id}`);
  const search = page.getByRole("searchbox", { name: "Cari izin" });
  const cards = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(cards).toHaveCount(8);

  await search.fill("stok");
  await expect(cards).toHaveText(["Izin", "Dipegang", "Produk dan stok"]);
  await search.fill("gaji");
  await expect(cards).toHaveText([
    "Izin",
    "Dipegang",
    "Tidak ada izin yang cocok",
  ]);
  await checkPage();

  await page.getByRole("button", { name: "Hapus pencarian" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(cards).toHaveCount(8);

  await search.fill("gaji");
  await expect(cards).toHaveCount(3);
  await search.press("Escape");
  await expect(cards).toHaveCount(8);
});

test("the focus and the selected area can be seen when Windows sets the colours", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/roles");
  const row = page.getByRole("row", { name: /^Kasir senior/ });
  await expect(row).toBeVisible();
  const withoutFocus = await row.screenshot();
  await page.getByRole("link", { name: /^Kasir senior/ }).focus();
  expect(withoutFocus.equals(await row.screenshot())).toBe(false);
  await page.keyboard.press("Enter");

  const cashier = area(page, "Di kasir");
  await expect(cashier).toHaveAttribute("aria-current", "true");
  const selected = await cashier.screenshot();
  await area(page, "Produk dan stok").click();
  await expect(cashier).not.toHaveAttribute("aria-current");
  expect(selected.equals(await cashier.screenshot())).toBe(false);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("the longest names fit", async ({ page, api, checkPage }) => {
    const role = {
      ...seniorCashierRole,
      name: "PenanggungJawabWilayah".repeat(3).slice(0, 60),
    };
    const person = { ...yoga, name: "Kusumowardhani".repeat(8).slice(0, 100) };
    api.answer("listRoles", ok([ownerRole, role], { total: 2 }));
    api.answer("listStaff", ok([rina, person], { total: 2 }));
    await page.goto("/roles");
    await expect(page.getByText(person.name)).toBeAttached();
    await checkPage();

    await page.getByRole("cell", { name: "8 izin" }).tap();
    await expect(title(page, role.name)).toBeVisible();
    await expect(page.getByRole("region", { name: "Dipegang" })).toContainText(
      person.name,
    );
    await checkPage();

    const row = area(page, "Penjualan dan laporan");
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await row.tap();
    await expect(
      page.getByRole("heading", { name: "Penjualan dan laporan" }),
    ).toBeInViewport({ ratio: 1 });
  });
});
