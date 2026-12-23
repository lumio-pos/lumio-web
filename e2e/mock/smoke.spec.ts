import type { Page } from "@playwright/test";
import { fail, held, noConnection, ok, session } from "./answers.ts";
import { expect, test } from "./test.ts";

test("opens the start page without errors", async ({
  page,
  api,
  baseURL,
  checkPage,
}) => {
  api.answer("getSession", ok(session()));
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
  await expect(
    page.getByRole("heading", { name: "Kamu sudah masuk" }),
  ).toBeVisible();

  await checkPage();
  expect(problems).toEqual([]);
});

test("offline, a page that is not loaded yet shows the error page", async ({
  page,
  api,
  context,
}) => {
  const signedOut = held(fail(401, "E-110006"));
  api.answer("getSession", signedOut);
  await page.goto("/");
  await expect.poll(() => api.requests("getSession")).toHaveLength(1);

  // The connection drops before the app can load the sign-in page.
  await context.setOffline(true);
  signedOut.release();

  await expect(
    page.getByRole("heading", { name: "Ada yang tidak beres" }),
  ).toBeVisible();
});

test("offline, the start page says so and opens when the connection is back", async ({
  page,
  api,
  context,
}) => {
  await page.goto("/tidak-ada");
  const link = page.getByRole("link", { name: "Ke halaman utama" });
  await expect(link).toBeVisible();
  // Chromium and WebKit ask the routes of a test even while they are offline.
  api.answer("getSession", noConnection);
  await context.setOffline(true);

  await link.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );

  api.answer("getSession", ok(session()));
  await context.setOffline(false);
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(
    page.getByRole("heading", { name: "Kamu sudah masuk" }),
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

test("a first page whose code takes long says that it loads", async ({
  page,
  checkPage,
}) => {
  const release = await holdPageCode(page);
  await page.goto("/sign-in", { waitUntil: "commit" });

  await expect(page.getByRole("status").getByLabel("Memuat")).toBeVisible();
  await expect(page).toHaveTitle("Lumio");
  await checkPage();
  release();

  await expect(
    page.getByRole("heading", { name: "Masuk ke Lumio" }),
  ).toBeFocused();
  await expect(page).toHaveTitle("Masuk · Lumio");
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
  const link = page.getByRole("link", { name: "Ke halaman utama" });
  await expect(link).toBeVisible();
  const release = await holdPageCode(page);
  await link.focus();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("status").getByLabel("Memuat")).toBeVisible();
  await expect(link).toHaveCount(0);
  await expect(page).toHaveTitle("Lumio");
  await checkPage();
  release();

  await expect(
    page.getByRole("heading", { name: "Kamu sudah masuk" }),
  ).toBeFocused();
  await expect(page).toHaveTitle("Lumio");
  await expect(page.getByLabel("Memuat")).toHaveCount(0);
  await checkPage();
});
