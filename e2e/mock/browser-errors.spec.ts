import { session } from "../../src/testing/session.ts";
import { fail, ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

test.beforeEach(({ api }) => {
  api.answer("getSession", ok(session()));
});

test("a page that breaks tells the API about it once", async ({
  page,
  api,
}) => {
  api.answer("createBrowserError", ok(null));
  await page.goto("/tidak-ada?search=Rina#token=a1b2c3");
  await expectSignedIn(page);
  // The app reloads for code that did not load, but not twice in ten seconds.
  await page.evaluate(() =>
    sessionStorage.setItem("lumio:preload-reload", String(Date.now())),
  );
  await page.route("**/assets/*.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: 'throw new TypeError("Broken by the test");',
    }),
  );
  await page.getByRole("link", { name: "Ke Beranda" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Ada yang tidak beres" }),
  ).toBeVisible();
  await expect
    .poll(() => api.requests("createBrowserError").map(({ body }) => body))
    .toEqual([
      expect.objectContaining({
        message: "TypeError: Broken by the test",
        pagePath: "/",
      }),
    ]);
});

test("an error that nothing caught is told without the address, and a report that fails changes nothing", async ({
  page,
  api,
}) => {
  api.answer("createBrowserError", fail(503, "E-100004"));
  await page.goto("/tidak-ada?search=Rina#token=a1b2c3");
  await expectSignedIn(page);
  await page.evaluate(() => {
    const error = new Error("Broken by the test");
    setTimeout(() => {
      throw error;
    });
    setTimeout(() => {
      throw error;
    });
    void Promise.reject(new Error("Broken promise"));
  });

  const bodies = () =>
    api.requests("createBrowserError").map(({ body }) => body);
  await expect
    .poll(() =>
      bodies()
        .map(({ message }) => message)
        .sort(),
    )
    .toEqual(["Error: Broken by the test", "Error: Broken promise"]);
  for (const body of bodies()) {
    expect(body.pagePath).toBe("/tidak-ada");
    expect(JSON.stringify(body)).not.toMatch(/Rina|a1b2c3/);
  }
  await expect(
    page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
  ).toBeVisible();
});
