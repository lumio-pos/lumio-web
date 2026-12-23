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
