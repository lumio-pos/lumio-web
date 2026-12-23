import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./test.ts";

test("opens the start page without errors", async ({ page, baseURL }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`exception: ${error.message}`));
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
  await expect(page.getByRole("heading", { name: "Lumio" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
  expect(problems).toEqual([]);
});

test("offline, a page that is not loaded yet shows the error page", async ({
  page,
  context,
}) => {
  await page.goto("/tidak-ada");
  const link = page.getByRole("link", { name: "Ke halaman utama" });
  await expect(link).toBeVisible();
  await context.setOffline(true);

  await link.click();

  await expect(
    page.getByRole("heading", { name: "Ada yang tidak beres" }),
  ).toBeVisible();
});
