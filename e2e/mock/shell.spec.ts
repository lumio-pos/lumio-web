import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { tenant } from "../../src/testing/tenant.ts";
import { fail, held, ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

const staffId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8cd1";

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

for (const { width, height, place } of [
  { width: 1440, height: 900, place: "beside" },
  { width: 1024, height: 768, place: "beside" },
  { width: 1023, height: 768, place: "above" },
  { width: 375, height: 667, place: "above" },
]) {
  test(`stands ${place} the page in a window ${width} wide`, async ({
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

    const sidebar = (await page.getByRole("banner").boundingBox())!;
    // Fails when there is a second one.
    const main = (await page.getByRole("main").boundingBox())!;
    if (place === "beside") {
      expect(sidebar).toEqual({ x: 0, y: 0, width: 248, height });
      expect(main).toMatchObject({ x: 248, y: 0, width: width - 248 });
    } else {
      expect(sidebar).toMatchObject({ x: 0, y: 0, width });
      expect(main).toMatchObject({ x: 0, y: sidebar.height, width });
    }
  });
}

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

    const sidebar = page.getByRole("banner");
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
  // Copies stand in for the pages that do not exist yet.
  const items = page.getByRole("navigation").getByRole("listitem");
  await items.filter({ hasText: "Beranda" }).evaluate((item) => {
    while (item.parentElement!.children.length < 11) {
      item.after(item.cloneNode(true));
    }
  });
  await page.getByRole("main").evaluate((main) => {
    main.style.height = "2000px";
  });
  await expect(items).toHaveCount(11);
  await checkPage();

  const lastLink = items.last().getByRole("link");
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
    await expectSignedIn(page, "Rina Wijaya");

    await page.getByRole("button", { name: "Keluar" }).click();

    const banner = (await page.getByRole("alert").boundingBox())!;
    const title = (await page
      .getByRole("heading", { level: 1 })
      .boundingBox())!;
    expect(title.y - banner.y - banner.height).toBeCloseTo(gap);
  });
}
