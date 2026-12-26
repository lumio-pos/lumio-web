import type { Page } from "@playwright/test";
import { kemang, sudirman } from "../../src/testing/outlets.ts";
import { allPermissions, without } from "../../src/testing/permissions.ts";
import {
  cashierRole,
  holders,
  ownerRole,
  rina,
  role,
  roles,
  seniorCashierRole,
  yoga,
} from "../../src/testing/roles.ts";
import { session } from "../../src/testing/session.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const owner = session({
  staffId: rina.id,
  role: { id: ownerRole.id, name: ownerRole.name },
  permissions: allPermissions,
});
const readOnly = {
  ...owner,
  subscriptionStatus: {
    ...owner.subscriptionStatus,
    state: "read_only" as const,
    sellingAllowed: false,
  },
};
const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
const seniorPage = `/roles/${seniorCashierRole.id}`;

test.beforeEach(({ api }) => {
  api.answer("getSession", ok(owner));
  api.answer("getStaff", ({ pathname }) =>
    ok(holders.find(({ id }) => pathname.endsWith(id))!),
  );
  api.answer("listRoles", ok(roles, { total: roles.length }));
  api.answer("listStaff", ok(holders, { total: holders.length }));
  api.answer("listOutlets", ok([kemang, sudirman], { total: 2 }));
  api.answer("getRole", ({ pathname }) =>
    ok(roles.find(({ id }) => pathname.endsWith(id))!),
  );
});

const title = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const menuButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Aksi untuk ${name}` });
const area = (page: Page, name: string) =>
  page.getByRole("region", { name: "Izin" }).getByRole("button", { name });
const scrollTop = (page: Page) => page.evaluate(() => window.scrollY);
const nameField = (page: Page) =>
  page.getByRole("textbox", { name: "Nama peran" });
const permission = (page: Page, name: string) =>
  page.getByRole("checkbox", { name });
const saveButton = (page: Page) =>
  page.getByRole("button", { name: "Simpan perubahan" });
const reasonOf = (page: Page) =>
  page.getByRole("tooltip", { includeHidden: true });

async function askToDelete(page: Page, name: string) {
  await menuButton(page, name).click();
  await page.getByRole("menuitem", { name: "Hapus peran" }).click();
}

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
  await expect(
    page.getByText("Terakhir diubah 18 Des 2026, 14.20."),
  ).toBeVisible();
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
  const edit = page.getByRole("menuitem", { name: "Ubah izin" });
  await expect(edit).toBeVisible();
  await expect(page).toHaveURL("/roles");
  await edit.click();
  await expect(page).toHaveURL(seniorPage);
});

for (const width of [1440, 320]) {
  test(`the page says why no role can be changed, ${width} wide`, async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("getSession", ok(readOnly));
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/roles");
    await page.getByRole("button", { name: "Buat peran" }).click({
      // Playwright waits for a button that can be used.
      force: true,
    });
    await expect(reasonOf(page)).toHaveText(reason);
    await expect(reasonOf(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(reasonOf(page)).toHaveCount(0);

    await menuButton(page, "Kasir senior").click();
    const edit = page.getByRole("menuitem", { name: "Ubah izin" });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(edit).toBeFocused();
    await expect(reasonOf(page)).toHaveText(reason);
    await expect(reasonOf(page)).toBeInViewport({ ratio: 1 });
    await checkPage();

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
  await expect(selected).toHaveText("Di kasir7 dari 7");

  await area(page, "Produk dan stok").click();
  const products = page.getByRole("region", { name: "Produk dan stok" });
  await expect(products.getByRole("heading")).toBeFocused();
  await expect(selected).toHaveText("Produk dan stok6 dari 6");
  expect((await products.boundingBox())!.y).toBe(20);
  await checkPage();

  // The page ends before the last card is at the top.
  await area(page, "Outlet dan usaha").click();
  await expect(selected).toHaveText("Outlet dan usaha5 dari 5");
  await expect(
    page.getByRole("region", { name: "Outlet dan usaha" }),
  ).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("region", { name: "Izin" })).toBeInViewport({
    ratio: 1,
  });

  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, -5000);
  await expect(selected).toHaveText("Di kasir7 dari 7");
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

test("the list of areas covers no focus ring above it", async ({
  page,
  api,
}) => {
  // Then the header ends with its button, without a line about the holders.
  api.answer(
    "getSession",
    ok({ ...owner, permissions: without("staff.view") }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/roles/${ownerRole.id}`);
  const copy = page.getByRole("button", { name: "Salin peran" });
  const { x, y, height } = (await copy.boundingBox())!;

  // The ring reaches 4 beyond the button.
  const isFree = await page.evaluate(
    ([left, top]) =>
      document.elementFromPoint(left, top)!.querySelector("h1") !== null,
    [x + 20, y + height + 3],
  );
  expect(isFree).toBe(true);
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
  await search.fill("xyz");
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

  await search.fill("xyz");
  await expect(cards).toHaveCount(3);
  await search.press("Escape");
  await expect(cards).toHaveCount(8);
});

test("the keyboard alone makes a role from a copy and changes it", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/roles");
  await page.getByRole("button", { name: "Buat peran" }).focus();
  await page.keyboard.press("Enter");
  await expect(nameField(page)).toBeFocused();
  await checkPage();
  await page.keyboard.type("Kepala toko");
  await page.keyboard.press(tab);
  const source = page.getByRole("button", { name: /Salin izin dari/ });
  await expect(source).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "Pemilik" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(source).toBeFocused();
  await expect(source).toContainText("Kasir");
  await checkPage();

  // The API keeps what the page sends.
  let made = role({
    name: "Kepala toko",
    permissions: cashierRole.permissions,
  });
  api.answer("createRole", () => {
    made = { ...made, id: api.requests("createRole")[0].body.id };
    return ok(made);
  });
  api.answer("getRole", () => ok(made));
  api.answer("updateRole", () => {
    const { permissions } = api.requests("updateRole")[0].body;
    made = { ...made, permissions: permissions ?? [], version: 2 };
    return ok(made);
  });
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await page.keyboard.press("Enter");
  await expect(title(page, "Kepala toko")).toBeFocused();
  await expect(page).toHaveURL(`/roles/${made.id}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await permission(page, "Mengatur printer").focus();
  await page.keyboard.press("Space");
  await expect(permission(page, "Melihat pengaturan jualan")).toBeChecked();
  await expect(page.getByText("2 izin lain ikut dicentang")).toBeInViewport({
    ratio: 1,
  });
  await checkPage();

  await saveButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Perubahan disimpan")).toBeInViewport({
    ratio: 1,
  });
  await expect(saveButton(page)).toBeFocused();
  expect(api.requests("createRole")).toHaveLength(1);
  expect(api.requests("updateRole").map(({ body }) => body)).toEqual([
    {
      permissions: [
        ...cashierRole.permissions,
        "printers.manage",
        "devices.view",
        "selling-settings.view",
      ],
    },
  ]);
});

test("a save that is refused keeps the changes and shows why", async ({
  page,
  api,
  checkPage,
}) => {
  // The name and the button are far above the last permission.
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/roles");
  await page.getByRole("link", { name: /^Kasir senior/ }).click();
  await nameField(page).fill("kasir");
  await page.getByText("Melihat outlet", { exact: true }).click();
  api.answer("updateRole", fail(409, "E-130002", { field: "name" }));
  await saveButton(page).click();

  const error = page.getByText(
    "Nama ini sudah dipakai peran Kasir. Coba nama lain.",
  );
  await expect(error).toBeInViewport({ ratio: 1 });
  await expect(nameField(page)).toBeFocused();
  await checkPage();

  await nameField(page).fill("Kasir pagi");
  await expect(error).toHaveCount(0);
  api.answer("updateRole", noConnection);
  await page.keyboard.press("Enter");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(nameField(page)).toHaveValue("Kasir pagi");
  await expect(permission(page, "Melihat outlet")).toBeChecked();
  await checkPage();
});

test("a form that gets locked keeps its changes and says why", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto(seniorPage);
  await page.getByText("Melihat outlet", { exact: true }).click();
  // The tenant stops paying while the form is open.
  api.answer("updateRole", fail(403, "E-100010"));
  api.answer("getSession", ok(readOnly));
  await saveButton(page).click();
  await expect(page.getByRole("alert")).toContainText("Peran belum tersimpan");
  await expect(saveButton(page)).toHaveAccessibleDescription(reason);
  await expect(permission(page, "Melihat outlet")).toBeChecked();
  await checkPage();

  // Playwright waits for a button that can be used.
  await page.getByRole("button", { name: "Hapus peran" }).click({
    force: true,
  });
  await expect(reasonOf(page)).toHaveText(reason);
  // The reason of the next button takes the place of the first one, which could
  // stay in the page unseen.
  await saveButton(page).hover({ force: true });
  await title(page, "Kasir senior").click();
  await expect(reasonOf(page)).toHaveCount(0);
});

test("Back asks before a change is lost", async ({ page }) => {
  await page.goto("/roles");
  await page.getByRole("link", { name: /^Kasir senior/ }).click();
  await nameField(page).fill("Kasir pagi");
  await page.goBack();
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await question.getByRole("button", { name: "Lanjut mengisi" }).click();
  await expect(question).toHaveCount(0);
  await expect(page).toHaveURL(seniorPage);
  await expect(nameField(page)).toHaveValue("Kasir pagi");
  await expect(nameField(page)).toBeFocused();

  await page.goBack();
  await question.getByRole("button", { name: "Buang" }).click();
  await expect(page).toHaveURL("/roles");
  await expect(title(page, "Peran")).toBeFocused();
});

test("Back asks above the menu of a narrow window too, and Lanjut mengisi closes both", async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto("/roles");
  await page.getByRole("link", { name: /^Kasir senior/ }).click();
  await nameField(page).fill("Kasir pagi");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Menu utama" })).toBeVisible();

  await page.goBack();
  await page.getByRole("button", { name: "Lanjut mengisi" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(title(page, "Kasir senior")).toBeFocused();
  await expect(page).toHaveURL(seniorPage);
  await expect(nameField(page)).toHaveValue("Kasir pagi");
});

test("a role goes only when nobody holds it", async ({
  page,
  api,
  checkPage,
}) => {
  // For the page of the person.
  api.answer("listInvitations", ok([], { total: 0 }));
  await page.goto("/roles");
  await expect(page.getByText(yoga.name)).toBeAttached();
  await askToDelete(page, "Kasir senior");
  const refusal = page.getByRole("dialog", {
    name: "Kasir senior masih dipakai 1 staf",
  });
  await expect(refusal).toContainText(yoga.name);
  await expect(refusal).toContainText(sudirman.name);
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(refusal).toHaveCount(0);
  await expect(menuButton(page, "Kasir senior")).toBeFocused();

  await askToDelete(page, "Kasir senior");
  await refusal.getByRole("link", { name: "Buka profil" }).click();
  await expect(page).toHaveURL(`/staff?staffId=${yoga.id}`);
  await expect(page.getByRole("dialog", { name: yoga.name })).toBeVisible();

  api.answer("listStaff", ok([rina], { total: 1 }));
  await page.goto(seniorPage);
  await page.getByRole("button", { name: "Hapus peran" }).click();
  const question = page.getByRole("alertdialog", {
    name: "Hapus Kasir senior?",
  });
  await expect(question).toContainText("Belum ada staf dengan peran ini.");
  await checkPage();
  const left = roles.filter((each) => each !== seniorCashierRole);
  api.answer("deleteRole", ok(null));
  api.answer("listRoles", ok(left, { total: left.length }));
  api.answer("getRole", fail(404, "E-130003"));
  await question.getByRole("button", { name: "Hapus peran" }).click();

  await expect(page.getByText("Peran dihapus")).toBeInViewport({ ratio: 1 });
  await expect(page).toHaveURL("/roles");
  await expect(title(page, "Peran")).toBeFocused();
  await expect(page.getByText("3 peran")).toBeVisible();
  expect(api.requests("deleteRole")).toHaveLength(1);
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

  const longRole = {
    ...seniorCashierRole,
    name: "PenanggungJawabWilayah".repeat(3).slice(0, 60),
  };
  const person = { ...yoga, name: "Kusumowardhani".repeat(8).slice(0, 100) };
  test.beforeEach(({ api }) => {
    api.answer("listRoles", ok([ownerRole, longRole], { total: 2 }));
    api.answer("listStaff", ok([rina, person], { total: 2 }));
    api.answer("getRole", ok(longRole));
  });

  test("the longest names fit where a role is read", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer(
      "getSession",
      ok({ ...owner, permissions: without("roles.manage") }),
    );
    await page.goto("/roles");
    await expect(page.getByText(person.name)).toBeAttached();
    await checkPage();

    await page.getByRole("cell", { name: "8 izin" }).tap();
    await expect(title(page, longRole.name)).toBeVisible();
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

  test("the longest names fit where a role is changed", async ({
    page,
    checkPage,
  }) => {
    await page.goto(seniorPage);
    await expect(nameField(page)).toHaveValue(longRole.name);
    await expect(page.getByText(person.name)).toBeVisible();
    await page.getByText("Mengelola staf", { exact: true }).tap();
    await expect(permission(page, "Melihat staf")).toBeChecked();
    await expect(page.getByText("2 izin lain ikut dicentang")).toBeInViewport({
      ratio: 1,
    });
    await checkPage();

    await page.getByRole("button", { name: "Hapus peran" }).tap();
    await expect(page.getByRole("dialog")).toContainText(person.name);
    await checkPage();
    await page.getByRole("button", { name: "Tutup" }).tap();

    // Leaves the change behind.
    await page.goto("/roles");
    await page.getByRole("button", { name: "Buat peran" }).tap();
    await page.getByRole("button", { name: /Salin izin dari/ }).tap();
    await page.getByRole("option", { name: longRole.name }).tap();
    await expect(page.getByText("8 izin ikut tersalin.")).toBeVisible();
    await checkPage();
  });
});
