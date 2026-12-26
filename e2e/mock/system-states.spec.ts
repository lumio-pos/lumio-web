import { without } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

const sizes = [
  { width: 1440, height: 900 },
  { width: 320, height: 640 },
];

test.beforeEach(({ api }) => {
  api.answer("getSession", ok(session()));
});

for (const size of sizes) {
  test(`an address without a page says so in a window ${size.width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize(size);
    await page.goto("/tidak-ada");

    await expectSignedIn(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Tidak ada halaman di alamat ini. Periksa lagi tautannya, atau mulai dari Beranda.",
      ),
    ).toBeVisible();
    await expect(page).toHaveTitle("Halaman tidak ditemukan · Lumio");
    await checkPage();

    await page.getByRole("link", { name: "Ke Beranda" }).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { level: 1, name: /^Selamat/ }),
    ).toBeFocused();
    await expect(page).toHaveURL("/");
  });

  test(`a page that the role may not open says so in a window ${size.width} wide`, async ({
    page,
    api,
    checkPage,
  }) => {
    // No page opens with this permission alone.
    api.answer("getSession", ok(session({ permissions: ["reports.view"] })));
    await page.setViewportSize(size);
    await page.goto("/tidak-ada");
    await page.getByRole("link", { name: "Ke Beranda" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Beranda", exact: true }),
    ).toBeFocused();
    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { name: "Kamu tidak punya akses ke Beranda" }),
    ).toBeVisible();
    await expect(
      main.getByText(
        "Peranmu tidak bisa membuka halaman ini. Kalau kamu perlu membukanya, minta pemilik usaha mengubah peranmu.",
      ),
    ).toBeVisible();
    await expect(main.getByRole("link")).toHaveCount(0);
    await expect(page).toHaveTitle("Beranda · Lumio");
    await checkPage();
  });

  test(`a page that the role may not open leads to Beranda in a window ${size.width} wide`, async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer(
      "getSession",
      ok(session({ permissions: without("billing.view", "billing.manage") })),
    );
    await page.setViewportSize(size);
    await page.goto("/billing");
    await expect(
      page.getByRole("heading", {
        name: "Kamu tidak punya akses ke Langganan",
      }),
    ).toBeVisible();
    await checkPage();

    await page
      .getByRole("main")
      .getByRole("link", { name: "Ke Beranda" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: /^Selamat/ }),
    ).toBeVisible();
    await expect(page).toHaveURL("/");
  });
}

test("offline, a page whose code is not there keeps the sidebar", async ({
  page,
  context,
  checkPage,
}) => {
  await page.goto("/tidak-ada");
  await expectSignedIn(page);
  await context.setOffline(true);
  await page.getByRole("link", { name: "Ke Beranda" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Ada yang tidak beres" }),
  ).toBeFocused();
  await expect(
    page.getByText(
      "Muat ulang halaman ini. Kalau masih terjadi, coba lagi nanti.",
    ),
  ).toBeVisible();
  await expectSignedIn(page, session().staffName);
  // The illustration is part of the code that is there.
  await expect
    .poll(() =>
      page
        .getByRole("main")
        .getByRole("presentation")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await checkPage({ isBroken: true });

  await context.setOffline(false);
  await page.getByRole("button", { name: "Muat ulang halaman" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /^Selamat/ }),
  ).toBeVisible();
});

test("a page that did not load offline opens at a press on its link when the connection is back", async ({
  page,
  context,
}) => {
  await page.goto("/tidak-ada");
  await expectSignedIn(page);
  await context.setOffline(true);
  await page.getByRole("link", { name: "Ke Beranda" }).click();
  await expect(
    page.getByRole("heading", { name: "Ada yang tidak beres" }),
  ).toBeVisible();

  await context.setOffline(false);
  await page.getByRole("link", { name: "Beranda", exact: true }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: /^Selamat/ }),
  ).toBeVisible();
});
