import type { Page } from "@playwright/test";
import {
  bintaro,
  denpasar,
  kemang,
  outlet,
  sudirman,
} from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, held, noConnection, ok } from "./answers.ts";
import { expect, expectSignedIn, keptInBrowser, test } from "./test.ts";

const currentPassword = "kopi-tubruk-pagi";
const password = "teh-manis-sore";
const saved =
  "Kata sandi baru tersimpan. Kamu tetap masuk di sini. Perangkat lain dan aplikasi pemilik sudah keluar.";

const title = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Akun saya" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Ganti kata sandi" });

async function fill(page: Page) {
  await field(page, "Kata sandi saat ini").fill(currentPassword);
  await field(page, "Kata sandi baru").fill(password);
  await field(page, "Ulangi kata sandi").fill(password);
}

/** Looks at all that outlives the dialog. */
async function expectPasswordsNowhere(page: Page) {
  const kept = [await keptInBrowser(page), await page.content()].join();
  expect(kept).not.toContain(currentPassword);
  expect(kept).not.toContain(password);
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime("2026-12-20T15:32:00+07:00");
  api.answer("getSession", ok(session({ permissions: allPermissions })));
  api.answer("getStaff", ok(staff()));
});

test("changes the password from the sidebar, with the keyboard alone", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("changePassword", [ok(null)]);
  await page.goto("/");
  await expectSignedIn(page, "Rina Wijaya");
  const trigger = button(page, "Akun Rina Wijaya Owner");
  await trigger.focus();

  await page.keyboard.press("Enter");
  await expect(item(page, "Akun saya")).toBeFocused();
  await checkPage();
  const row = (await trigger.boundingBox())!;
  const menu = (await page.getByRole("menu").boundingBox())!;
  expect(menu.y + menu.height).toBeLessThan(row.y);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(item(page, "Akun saya")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(dialog(page)).toBeVisible();
  await expect(page).toHaveURL("/account?dialog=change-password");
  await expect(field(page, "Kata sandi saat ini")).toBeFocused();
  await checkPage();
  await page.keyboard.type(currentPassword);
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await page.keyboard.type(password);
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await page.keyboard.type(password);
  await page.keyboard.press("Enter");

  await expect(page.getByRole("alert")).toContainText(saved);
  await expect(dialog(page)).toHaveCount(0);
  await expect(title(page)).toBeFocused();
  await expect(page).toHaveURL("/account");
  expect(api.requests("changePassword").map(({ body }) => body)).toEqual([
    { currentPassword, newPassword: password },
  ]);
  await expectPasswordsNowhere(page);
  await checkPage();

  await page.keyboard.press(tab);
  await expect(button(page, "Tutup")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(title(page)).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goForward();
  await expect(title(page)).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
});

test("Back leaves the dialog with everything in it, but not while it sends", async ({
  page,
  api,
}) => {
  const answer = held(noConnection);
  api.answer("changePassword", [answer, ok(null)]);
  await page.goto("/account");
  await button(page, "Ganti kata sandi").press("Enter");
  await fill(page);
  await page.keyboard.press("Enter");
  await expect(button(page, "Batal")).toBeDisabled();

  await page.goBack();
  await expect(page).toHaveURL("/account?dialog=change-password");
  await expect(dialog(page)).toBeVisible();
  answer.release();
  await expect(dialog(page).getByRole("alert")).toHaveText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  await expect(field(page, "Kata sandi baru")).toHaveValue(password);

  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page).toHaveURL("/account");
  await expect(title(page)).toBeFocused();
  await expectPasswordsNowhere(page);

  await page.goForward();
  await expect(dialog(page)).toBeVisible();
  for (const name of [
    "Kata sandi saat ini",
    "Kata sandi baru",
    "Ulangi kata sandi",
  ]) {
    await expect(field(page, name)).toHaveValue("");
  }
  await expect(dialog(page).getByRole("alert")).toHaveCount(0);
});

test("a wrong current password is told at its field and leaves the person signed in", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("changePassword", [
    fail(400, "E-110010", { field: "currentPassword" }),
    ok(null),
  ]);
  await page.goto("/account?dialog=change-password");
  await fill(page);
  await page.keyboard.press("Enter");

  const current = field(page, "Kata sandi saat ini");
  await expect(current).toBeFocused();
  await expect(current).toHaveAccessibleDescription(
    "Kata sandi ini belum diterima. Cek ketikanmu. Kalau tetap gagal, tunggu 15 menit lalu coba lagi.",
  );
  await checkPage();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText(saved);
  await expectSignedIn(page);
});

test("the own profile in Staf is one press away, and Back returns", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listStaff", ok([staff()], { total: 1 }));
  api.answer("listRoles", ok([], { total: 0 }));
  await page.goto("/account");
  await expect(page.getByText("Semua outlet")).toBeVisible();
  await checkPage();

  await page.getByRole("link", { name: "Buka di Staf" }).press("Enter");

  await expect(page.getByRole("dialog", { name: "Rina Wijaya" })).toBeVisible();
  await expect(page).toHaveURL(`/staff?staffId=${session().staffId}`);
  await page.goBack();
  await expect(title(page)).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("shows long names and opens the menu below the row", async ({
    page,
    api,
    checkPage,
  }) => {
    const name = "Kusumowardhani".repeat(8).slice(0, 100);
    const outlets = [
      bintaro,
      denpasar,
      kemang,
      sudirman,
      outlet("Tebet Timur Dalam Raya"),
      outlet("Ubud"),
    ];
    const role = { ...session().role, name: "PenanggungJawabWilayah" };
    const outletIds = outlets.map(({ id }) => id);
    api.answer(
      "getSession",
      ok(session({ role, outletIds, permissions: allPermissions })),
    );
    api.answer(
      "getStaff",
      ok(staff({ name, hasAllOutlets: false, outletIds })),
    );
    api.answer("listOutlets", ok(outlets, { total: outlets.length }));
    api.answer("changePassword", [ok(null)]);
    await page.goto("/account");
    await expect(
      page.getByText(
        "Kopi Senja · Bintaro, Kopi Senja · Denpasar, Kopi Senja · Kemang, Kopi Senja · Sudirman, Kopi Senja · Tebet Timur Dalam Raya dan 1 lainnya",
      ),
    ).toBeVisible();
    await checkPage();

    const trigger = button(page, `Akun ${name} ${role.name}`);
    await trigger.tap();
    const menu = page.getByRole("menu");
    await expect(menu).toBeInViewport({ ratio: 1 });
    const row = (await trigger.boundingBox())!;
    expect((await menu.boundingBox())!.y).toBeGreaterThan(row.y + row.height);
    await checkPage();

    await item(page, "Ganti kata sandi").tap();
    await expect(dialog(page)).toBeVisible();
    await expect(field(page, "Kata sandi saat ini")).toBeFocused();
    await checkPage();
    await fill(page);
    await button(page, "Simpan kata sandi").tap();
    await expect(page.getByRole("alert")).toContainText(saved);
    await checkPage();
    await button(page, "Tutup").tap();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("signs out from the menu", async ({ page, api }) => {
    api.answer("deleteSession", [ok(null)]);
    await page.goto("/account");
    await expectSignedIn(page);
    await button(page, "Akun Rina Wijaya Owner").tap();
    await expect(item(page, "Keluar")).toBeVisible();
    api.answer("getSession", fail(401, "E-110006"));

    await item(page, "Keluar").tap();

    await expect(
      page.getByRole("heading", { name: "Masuk ke Lumio" }),
    ).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
  });
});
