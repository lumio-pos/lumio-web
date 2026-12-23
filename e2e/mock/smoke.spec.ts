import AxeBuilder from "@axe-core/playwright";
import type {
  ErrorBody,
  SessionBody,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import { expect, test } from "./test.ts";

const id = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c9d";
const signedIn: SessionBody = {
  success: true,
  message: "OK.",
  meta: {},
  errors: [],
  result: {
    accountId: id,
    tenantId: id,
    staffId: id,
    email: "siti@warungsiti.example",
    csrfToken: "a".repeat(64),
    idleExpiresAt: "2026-12-19T09:30:00.000Z",
    expiresAt: "2026-12-19T21:00:00.000Z",
    role: { id, name: "Owner" },
    permissions: ["sales.sell"],
    outletIds: [id],
    subscriptionStatus: {
      state: "trial",
      sellingAllowed: true,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
    },
  },
};
const signedOut: ErrorBody = {
  success: false,
  message: "Not signed in.",
  meta: {},
  errors: [{ code: "E-110006", field: "_root", message: "Not signed in." }],
  result: null,
};

test("opens the start page without errors", async ({ page, baseURL }) => {
  await page.route("/api/auth/get-session", (route) =>
    route.fulfill({ json: signedIn }),
  );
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
  await expect(
    page.getByRole("heading", { name: "Kamu sudah masuk" }),
  ).toBeVisible();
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
  // The connection drops before the app can load the sign-in page.
  await page.route("/api/auth/get-session", async (route) => {
    await context.setOffline(true);
    await route.fulfill({ status: 401, json: signedOut });
  });

  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Ada yang tidak beres" }),
  ).toBeVisible();
});

test("offline, the start page says so and opens when the connection is back", async ({
  page,
  context,
}) => {
  await page.goto("/tidak-ada");
  const link = page.getByRole("link", { name: "Ke halaman utama" });
  await expect(link).toBeVisible();
  // Chromium and WebKit ask the routes of a test even while they are offline.
  await page.route("/api/auth/get-session", (route) => route.abort());
  await context.setOffline(true);

  await link.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );

  await context.setOffline(false);
  await page.route("/api/auth/get-session", (route) =>
    route.fulfill({ json: signedIn }),
  );
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(
    page.getByRole("heading", { name: "Kamu sudah masuk" }),
  ).toBeVisible();
});
