import type { Page } from "@playwright/test";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { held, noConnection, ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

test("opens the start page without errors", async ({
  page,
  api,
  baseURL,
  checkPage,
}) => {
  api.answer("getSession", ok(session()));
  api.answer("getStaff", ok(staff()));
  const problems: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== baseURL)
      problems.push(`other origin: ${request.url()}`);
  });
  page.on("requestfailed", (request) =>
    problems.push(`failed: ${request.url()}`),
  );
  page.on("response", (response) => {
    if (!response.ok())
      problems.push(`status ${response.status()}: ${response.url()}`);
  });

  await page.goto("/");
  await expectSignedIn(page);

  await checkPage();
  expect(problems).toEqual([]);
});

test("offline, a page that is not loaded yet shows the error page", async ({
  page,
  context,
}) => {
  await page.goto("/sign-in");
  const link = page.getByRole("link", { name: "Lupa kata sandi?" });
  await expect(link).toBeVisible();

  await context.setOffline(true);
  await link.click();

  await expect(
    page.getByRole("heading", { name: "Ada yang tidak beres" }),
  ).toBeVisible();
});

/** Holds the code that the app loads after its start, page by page. */
async function holdPageCode(page: Page) {
  const { released, release } = held(ok(null));
  const start = await (await page.request.get("/")).text();
  await page.route(
    ({ pathname }) => pathname.endsWith(".js") && !start.includes(pathname),
    async (route) => {
      await released;
      await route.continue();
    },
  );
  return release;
}

test("without a connection the start page says so, and opens when it is back", async ({
  page,
  api,
}) => {
  // Code that waits stands for code that no connection brings.
  const release = await holdPageCode(page);
  api.answer("getSession", noConnection);
  await page.goto("/");
  await expect(page.getByRole("alert")).toHaveText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );

  api.answer("getSession", ok(session()));
  release();
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expectSignedIn(page);
});

test("a first page whose code takes long says that it loads", async ({
  page,
  checkPage,
}) => {
  const release = await holdPageCode(page);
  await page.goto("/forgot-password", { waitUntil: "commit" });

  await expect(page.getByRole("status").getByLabel("Memuat")).toBeVisible();
  await expect(page).toHaveTitle("Lumio");
  await checkPage();
  release();

  await expect(page.getByRole("textbox", { name: "Email" })).toBeFocused();
  await expect(page).toHaveTitle("Lupa kata sandi · Lumio");
  await expect(page.getByLabel("Memuat")).toHaveCount(0);
  await checkPage();
});

test("a next page whose code takes long says that it loads", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("getSession", ok(session()));
  await page.goto("/tidak-ada");
  const link = page.getByRole("link", { name: "Ke Beranda" });
  await expect(link).toBeVisible();
  const release = await holdPageCode(page);
  await link.focus();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("status").getByLabel("Memuat")).toBeVisible();
  await expect(link).toHaveCount(0);
  await expectSignedIn(page);
  await expect(page).toHaveTitle("Lumio");
  await checkPage();
  release();

  await expectSignedIn(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page).toHaveTitle("Beranda · Lumio");
  await expect(page.getByLabel("Memuat")).toHaveCount(0);
  await checkPage();
});
