import type { Page } from "@playwright/test";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { tenant } from "../../src/testing/tenant.ts";
import { fail, held, ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

const staffId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8cd1";
const menuButton = (page: Page) =>
  page.getByRole("button", { name: "Menu", exact: true });
const menu = (page: Page) => page.getByRole("dialog", { name: "Menu utama" });

/** Copies of the first item stand in for the pages that do not exist yet. */
async function fillMenu(page: Page) {
  const items = page.getByRole("navigation").getByRole("listitem");
  await items.first().evaluate((item) => {
    while (item.parentElement!.children.length < 11) {
      item.after(item.cloneNode(true));
    }
  });
  await expect(items).toHaveCount(11);
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime("2026-12-20T15:32:00+07:00");
  api.answer("getSession", ok(session({ staffId })));
  // Like the API, which finds no profile for the id of something else.
  api.answer("getStaff", (url) =>
    url.pathname === `/api/staff/${staffId}`
      ? ok(staff())
      : fail(404, "E-160001"),
  );
});

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  test(`stands beside the page in a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");

    await expectSignedIn(page, "Rina Wijaya");
    await expect(page.getByText("Kopi Senja")).toBeVisible();
    await expect(page.getByText("Owner")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Selamat sore, Rina" }),
    ).toBeVisible();
    await expect(page.getByText("Minggu, 20 Des 2026")).toBeVisible();
    await checkPage();

    const sidebar = await page.getByRole("banner").boundingBox();
    // Fails when there is a second one.
    const main = await page.getByRole("main").boundingBox();
    expect(sidebar).toEqual({ x: 0, y: 0, width: 248, height });
    const mark = page.getByRole("banner").locator("svg").first();
    expect(await mark.boundingBox()).toEqual({
      x: 28,
      y: 32,
      width: 40,
      height: 40,
    });
    expect(main).toMatchObject({ x: 248, y: 0, width: width - 248 });
  });
}

for (const { width, height } of [
  { width: 1023, height: 768 },
  { width: 375, height: 667 },
]) {
  test(`is a bar with a button for the menu in a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");

    await expectSignedIn(page);
    await expect(page.getByText("Kopi Senja")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Selamat sore, Rina" }),
    ).toBeVisible();
    await checkPage();
    const bar = await page.getByRole("banner").boundingBox();
    const main = await page.getByRole("main").boundingBox();
    expect(bar).toEqual({ x: 0, y: 0, width, height: 81 });
    expect(main).toMatchObject({ x: 0, y: 81, width });

    await menuButton(page).click();
    await expect(menu(page).getByRole("link").first()).toBeFocused();
    await expect(menu(page).getByText("Kopi Senja")).toBeVisible();
    await expect(menu(page).getByText("Rina Wijaya")).toBeVisible();
    await expect(menu(page).getByText("Owner")).toBeVisible();
    expect(await menu(page).boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: 320,
      height,
    });
    await checkPage();
    await page.keyboard.press("Escape");
    await expect(menuButton(page)).toBeFocused();
    await expect(menu(page)).toHaveCount(0);

    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("banner")).toBeHidden();
  });
}

test("every page in the menu of a narrow window can be reached with the keyboard alone", async ({
  page,
  checkPage,
  tab,
}) => {
  await page.setViewportSize({ width: 1023, height: 400 });
  await page.goto("/account");
  await expectSignedIn(page);
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await expect(menuButton(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();
  await fillMenu(page);
  const links = menu(page).getByRole("link");
  await expect(links.first()).toBeFocused();
  await page.keyboard.press(`Shift+${tab}`);
  await expect(
    menu(page).getByRole("button", { name: "Tutup menu" }),
  ).toBeFocused();
  await page.keyboard.press(tab);
  for (const link of await links.all()) {
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
    await page.keyboard.press(tab);
  }
  await expect(
    menu(page).getByRole("button", { name: "Akun Rina Wijaya Owner" }),
  ).toBeFocused();
  await checkPage();
  await page.keyboard.press(tab);
  await expect(
    menu(page).getByRole("button", { name: "Keluar" }),
  ).toBeFocused();

  // Safari on a Mac does not go round to the first one.
  await page.keyboard.press("Escape");
  await expect(menuButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(links.first()).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", { name: "Selamat sore, Rina" }),
  ).toBeFocused();
  await expect(page).toHaveURL("/");
  await expect(menu(page)).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 667 } });

  test("every page in the menu can be reached with a finger", async ({
    page,
    checkPage,
  }) => {
    await page.goto("/account");
    await menuButton(page).tap();
    await menu(page).getByRole("link", { name: "Beranda" }).tap();
    await expect(
      page.getByRole("heading", { name: "Selamat sore, Rina" }),
    ).toBeFocused();
    await expect(menu(page)).toHaveCount(0);

    await menuButton(page).tap();
    await fillMenu(page);
    const last = menu(page).getByRole("link").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(
      menu(page).getByRole("button", { name: "Keluar" }),
    ).toBeInViewport({ ratio: 1 });
    await checkPage();

    // Beside the menu.
    await page.touchscreen.tap(360, 300);
    await expect(menu(page)).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();
  });
});

test("the menu takes a press as soon as it opens", async ({ page }) => {
  await page.setViewportSize({ width: 1023, height: 700 });
  await page.goto("/");
  await menuButton(page).click();
  const link = menu(page).getByRole("link", { name: "Outlet" });
  const place = (await link.boundingBox())!;
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();

  await menuButton(page).click();
  await page.mouse.click(place.x + 20, place.y + 10);

  await expect(page).toHaveURL("/outlets");
});

test("the page behind the menu does not scroll, and a window that grows has the sidebar again", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1023, height: 700 });
  await page.goto("/");
  await expectSignedIn(page);
  await page.getByRole("main").evaluate((main) => {
    main.style.height = "2000px";
  });
  await menuButton(page).click();
  await expect(menu(page)).toBeVisible();
  await page.mouse.move(800, 300);
  await page.mouse.wheel(0, 600);
  await page.keyboard.press("Escape");
  await expect(menuButton(page)).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);

  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 700 });

  await expect(menu(page)).toHaveCount(0);
  await expectSignedIn(page, "Rina Wijaya");
  await checkPage();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test("a window that gets narrow keeps the place in the page, and the focus is not lost", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto("/");
  await expectSignedIn(page);
  await page.getByRole("main").evaluate((main) => {
    main.style.height = "2000px";
  });
  await page.evaluate(() => scrollTo(0, 600));

  await page.setViewportSize({ width: 1023, height: 700 });

  await expect(menuButton(page)).toBeAttached();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).not.toBeInViewport();

  await page.setViewportSize({ width: 1024, height: 700 });
  await page.getByRole("link", { name: "Beranda" }).focus();
  await page.setViewportSize({ width: 1023, height: 700 });

  await expect(title).toBeFocused();
  await expect(title).not.toBeInViewport();
});

test("does not flash the email before the name", async ({ page, api }) => {
  const names = held(ok(staff()));
  api.answer("getStaff", names);
  await page.goto("/");
  await expectSignedIn(page);
  const email = page.getByText(session().email);
  await expect(email).toBeAttached();
  await expect(email).toBeHidden({ timeout: 1 });

  // On a slow line the person can still see who is signed in.
  await expect(email).toBeVisible();
  names.release();
  await expect(page.getByText("Rina Wijaya")).toBeVisible();
});

test("works with the keyboard, from the skip link to the sign-out", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/");
  await expectSignedIn(page, "Rina Wijaya");
  const entries = await page.evaluate(() => history.length);

  await page.keyboard.press(tab);
  const skipLink = page.getByRole("link", { name: "Langsung ke isi" });
  await expect(skipLink).toBeFocused();
  // Out of sight without the focus.
  await expect(skipLink).toHaveCSS("clip-path", "none");
  await checkPage();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => history.length)).toBe(entries);

  await page.keyboard.press(`Shift+${tab}`);
  const signOut = page.getByRole("button", { name: "Keluar" });
  await expect(signOut).toBeFocused();
  await page.keyboard.press(`Shift+${tab}`);
  const userMenu = page.getByRole("button", {
    name: "Akun Rina Wijaya Owner",
  });
  await expect(userMenu).toBeFocused();
  await page.keyboard.press(`Shift+${tab}`);
  // Whichever page is the last one of the list.
  await expect(
    page.getByRole("navigation").getByRole("link").and(page.locator(":focus")),
  ).toBeVisible();
  await page.keyboard.press(tab);
  await expect(userMenu).toBeFocused();
  await page.keyboard.press(tab);

  const answer = held(ok(null));
  api.answer("deleteSession", [answer]);
  await page.keyboard.press("Enter");
  await expect(signOut.getByLabel("Memuat")).toBeVisible();
  await expect(signOut).toBeFocused();
  await checkPage();
  api.answer("getSession", fail(401, "E-110006"));
  answer.release();
  await expect(
    page.getByRole("heading", { name: "Masuk ke Lumio" }),
  ).toBeFocused();
});

// The longest that the API takes for each, without a place to break.
const longNames = {
  business: "KopiSenjaNusantara".repeat(6).slice(0, 100),
  person: "Kusumowardhani".repeat(8).slice(0, 100),
  role: "PenanggungJawabWilayah".repeat(3).slice(0, 60),
};
for (const width of [1440, 320]) {
  test(`cuts long names off after one line in a window ${width} wide`, async ({
    page,
    api,
    checkPage,
  }) => {
    const role = { ...session().role, name: longNames.role };
    api.answer("getSession", ok(session({ role })));
    api.answer("getTenant", ok(tenant({ name: longNames.business })));
    api.answer("getStaff", ok(staff({ name: longNames.person })));
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    await expectSignedIn(page);

    let sidebar = page.getByRole("banner");
    if (width === 320) {
      const business = sidebar.getByText(longNames.business);
      expect((await business.boundingBox())!.height).toBeLessThanOrEqual(20);
      await expect(menuButton(page)).toBeInViewport({ ratio: 1 });
      await checkPage();
      await menuButton(page).click();
      sidebar = menu(page);
      // Leaves a strip of the page to press on.
      expect((await sidebar.boundingBox())!.width).toBe(272);
    }
    for (const name of Object.values(longNames)) {
      const line = sidebar.getByText(name);
      await expect(line).toBeInViewport({ ratio: 1 });
      await expect(line).toHaveAttribute("title", name);
      expect((await line.boundingBox())!.height).toBeLessThanOrEqual(20);
    }
    expect(
      await sidebar.evaluate(
        ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
      ),
      "pixels that stick out of the sidebar",
    ).toBe(0);
    await expect(page.getByRole("button", { name: "Keluar" })).toBeInViewport({
      ratio: 1,
    });
    await checkPage();
  });
}

test("keeps the brand and the sign-out in view while eleven items and the page scroll", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.goto("/");
  await expectSignedIn(page, "Rina Wijaya");
  await fillMenu(page);
  await page.getByRole("main").evaluate((main) => {
    main.style.height = "2000px";
  });
  await checkPage();

  const lastLink = page.getByRole("navigation").getByRole("link").last();
  await expect(lastLink).not.toBeInViewport();
  await lastLink.focus();
  await expect(lastLink).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.mouse.move(800, 200);
  await page.mouse.wheel(0, 1000);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);

  for (const part of [
    page.getByText("Lumio", { exact: true }),
    page.getByText("Kopi Senja"),
    page.getByRole("button", { name: "Keluar" }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
});

for (const { width, gap } of [
  { width: 1440, gap: 24 },
  { width: 768, gap: 24 },
  { width: 320, gap: 16 },
]) {
  test(`puts a banner ${gap} above the title in a window ${width} wide`, async ({
    page,
    api,
  }) => {
    api.answer("deleteSession", fail(400, "E-100008"));
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    await expectSignedIn(page);

    if (width < 1024) await menuButton(page).click();
    await page.getByRole("button", { name: "Keluar" }).click();

    const banner = (await page.getByRole("alert").boundingBox())!;
    const title = (await page
      .getByRole("heading", { level: 1 })
      .boundingBox())!;
    expect(title.y - banner.y - banner.height).toBeCloseTo(gap);
  });
}
