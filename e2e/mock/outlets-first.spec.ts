import type { Page } from "@playwright/test";
import type { Session } from "../../src/lib/api/generated/model/index.valibot.ts";
import { now } from "../../src/testing/now.ts";
import { sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

const made = { ...sudirman, timeZone: "Asia/Makassar" as const };

function owner(changes: Partial<Session> = {}) {
  return ok(
    session({ permissions: allPermissions, outletIds: [], ...changes }),
  );
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer("getSession", owner());
  api.answer("getStaff", ok(staff()));
  api.answer("listLegalEntities", ok([], { total: 0 }));
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const nameField = (page: Page) =>
  page.getByRole("textbox", { name: "Nama outlet" });
const zone = (page: Page) => page.getByRole("button", { name: /Zona waktu$/ });
const cutoff = (page: Page) =>
  page.getByRole("button", { name: /Pergantian hari bisnis$/ });
const create = (page: Page) =>
  page.getByRole("button", { name: "Buat outlet" });

test("the keyboard alone leads a new owner from the sign-in page over the first outlet to Beranda", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("getSession", fail(401, "E-110006"));
  api.answer("createSession", owner());
  await page.goto("/sign-in");
  await page
    .getByRole("textbox", { name: "Email" })
    .fill("siti@warungsiti.example");
  await page
    .getByRole("textbox", { name: "Kata sandi" })
    .fill("kopi-tubruk-pagi");
  api.answer("getSession", owner());
  await page.keyboard.press("Enter");

  await expect(title(page)).toHaveText("Buat outlet pertamamu");
  await expect(page).toHaveURL("/first-outlet");
  await expect(page).toHaveTitle("Buat outlet pertamamu · Lumio");
  await expect(nameField(page)).toBeFocused();
  await checkPage();
  await page.keyboard.type(made.name);
  await page.keyboard.press(tab);
  await page.keyboard.type("Jl. Jend. Sudirman No. 12, Jakarta Pusat");
  await page.keyboard.press(tab);
  await expect(zone(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: /^WIB/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(zone(page)).toHaveText("WITA · Waktu Indonesia Tengah");
  await expect(zone(page)).toBeFocused();
  await page.keyboard.press(tab);
  await expect(cutoff(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "00.00" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(cutoff(page)).toHaveText("01.00");
  await expect(cutoff(page)).toBeFocused();
  await page.keyboard.press(tab);
  await expect(create(page)).toBeFocused();

  // The answer gets lost, and nobody can say whether the outlet exists.
  api.answer("createOutlet", [noConnection, ok(made)]);
  api.answer("getSession", noConnection);
  await page.keyboard.press("Enter");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(nameField(page)).toHaveValue(made.name);
  await expect(create(page)).toBeFocused();
  await checkPage();

  api.answer("getSession", owner({ outletIds: [made.id] }));
  api.answer("listOutlets", ok([made], { total: 1 }));
  await page.keyboard.press("Enter");

  await expectSignedIn(page, "Rina Wijaya");
  await expect(title(page)).toHaveText("Selamat siang, Rina");
  await expect(title(page)).toBeFocused();
  await expect(page).toHaveURL("/");
  await checkPage();
  const [first, second, ...more] = api.requests("createOutlet");
  expect(second.body).toEqual(first.body);
  expect(first.body).toMatchObject({
    name: made.name,
    timeZone: "Asia/Makassar",
    businessDayCutoff: "01:00",
  });
  expect(more).toEqual([]);
});

test("a correction after a lost answer stays, and the page leads to the outlets", async ({
  page,
  api,
  checkPage,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  api.answer("createOutlet", [noConnection, fail(409, "E-100009")]);
  api.answer("listOutlets", ok([made], { total: 1 }));
  await page.goto("/");
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(made.name);
  api.answer("getSession", noConnection);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "Tidak bisa terhubung ke Lumio.",
  );

  api.answer("getSession", owner({ outletIds: [made.id] }));
  const sessionRead = page.waitForResponse("**/api/auth/get-session");
  await page.keyboard.type(" 2");
  await page.keyboard.press("Enter");
  await sessionRead;

  const wayOn = page.getByRole("link", { name: "Buka Outlet" });
  await expect(wayOn).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("alert")).toContainText(
    "Outlet ini sudah tersimpan dengan isian sebelumnya. Ubah dari halaman Outlet.",
  );
  await checkPage();
  await expect(nameField(page)).toHaveValue(`${made.name} 2`);

  await wayOn.click();
  await page
    .getByRole("alertdialog", { name: "Buang perubahan?" })
    .getByRole("button", { name: "Buang" })
    .click();
  await expect(page).toHaveURL("/outlets");
  await expect(title(page)).toHaveText("Outlet");
  await expect(page.getByRole("rowheader", { name: made.name })).toBeVisible();
});

test("Back asks before it takes what is typed, and then leaves", async ({
  page,
}) => {
  await page.goto("/outlets");
  await page.getByRole("link", { name: "Beranda" }).click();
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type("Sudirman");
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });

  await page.goBack();
  await question.getByRole("button", { name: "Lanjut mengisi" }).click();
  await expect(question).toBeHidden();
  await expect(page).toHaveURL("/first-outlet");
  await expect(nameField(page)).toHaveValue("Sudirman");
  await expect(nameField(page)).toBeFocused();

  await page.goBack();
  await question.getByRole("button", { name: "Buang" }).click();
  await expect(page).toHaveURL("/outlets");
  await expect(title(page)).toHaveText("Outlet");
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 320, height: 640 },
]) {
  test(`at ${viewport.width} wide all of the page can be reached, and its header stands as on the sign-in page`, async ({
    page,
    api,
    checkPage,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(nameField(page)).toBeFocused();
    const header = await page.getByRole("banner").boundingBox();
    await create(page).click();
    await expect(page.getByText("Tulis nama outlet.")).toBeVisible();
    await expect(nameField(page)).toBeFocused();
    await checkPage();

    for (const part of [
      page.getByRole("button", { name: "Keluar" }),
      title(page),
      nameField(page),
      cutoff(page),
      create(page),
      page.getByText("Masa coba 30 hari sudah termasuk outlet ini."),
      page.getByText("© 2026 Lumio"),
    ]) {
      await part.scrollIntoViewIfNeeded();
      await expect(part).toBeInViewport({ ratio: 1 });
    }

    api.answer("getSession", fail(401, "E-110006"));
    await page.goto("/sign-in");
    await expect(title(page)).toHaveText("Masuk ke Lumio");
    expect(await page.getByRole("banner").boundingBox()).toEqual(header);
  });
}

test("with text at 200 percent on a phone the button stands clear of the name", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(nameField(page)).toBeFocused();
  // As the text size of a phone does it, which no engine can be told here.
  await page.evaluate(() => {
    const root = document.documentElement;
    for (const font of ["--lumio-font-title-l", "--lumio-font-label"]) {
      const doubled = getComputedStyle(root)
        .getPropertyValue(font)
        .replace(/[\d.]+(?=px)/g, (size) => `${Number(size) * 2}`);
      root.style.setProperty(font, doubled);
    }
  });

  const name = await page.getByRole("banner").evaluate((header) => {
    const range = document.createRange();
    const texts = [...header.childNodes].filter((node) => node instanceof Text);
    range.selectNode(texts[0]);
    const { right, bottom, height } = range.getBoundingClientRect();
    return { text: range.toString(), right, bottom, height };
  });
  const button = (await page
    .getByRole("button", { name: "Keluar" })
    .boundingBox())!;
  expect(name).toMatchObject({ text: "Lumio" });
  expect(name.height).toBeGreaterThan(40);
  expect(button.x >= name.right || button.y >= name.bottom).toBe(true);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("taps make the outlet, or sign out without a question", async ({
    page,
    api,
  }) => {
    await page.goto("/");
    await nameField(page).fill(made.name);
    await cutoff(page).tap();
    await page.getByRole("option", { name: "02.00" }).tap();
    await expect(cutoff(page)).toHaveText("02.00");

    api.answer("deleteSession", ok(null));
    api.answer("getSession", fail(401, "E-110006"));
    await page.getByRole("button", { name: "Keluar" }).tap();
    await expect(title(page)).toHaveText("Masuk ke Lumio");

    api.answer("getSession", owner());
    await page.goto("/");
    await nameField(page).fill(made.name);
    api.answer("createOutlet", ok(made));
    api.answer("getSession", owner({ outletIds: [made.id] }));
    await create(page).tap();
    await expectSignedIn(page);
    await expect(title(page)).toHaveText(/^Selamat /);
  });
});
