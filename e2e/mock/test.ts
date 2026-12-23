import AxeBuilder from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import type * as endpoints from "../../src/lib/api/generated/endpoints.ts";
import type { ErrorBody } from "../../src/lib/api/generated/model/index.valibot.ts";
import { salesSummary } from "../../src/testing/sales.ts";
import { tenant } from "../../src/testing/tenant.ts";
import { fail, ok } from "./answers.ts";
import type { Answer } from "./answers.ts";

export { expect };

const operations = {
  getSession: "GET /api/auth/get-session",
  createSession: "POST /api/auth/sign-in/email",
  deleteSession: "POST /api/auth/sign-out",
  startRegistration: "POST /api/auth/sign-up/email",
  confirmRegistration: "POST /api/auth/verify-email",
  requestPasswordReset: "POST /api/auth/request-password-reset",
  confirmPasswordReset: "POST /api/auth/reset-password",
  acceptInvitation: "POST /api/invitations/accept",
  getTenant: "GET /api/tenant",
  getStaff: "GET /api/staff/{staffId}",
  listOutlets: "GET /api/outlets",
  getSalesSummaryReport: "GET /api/reports/sales-summary",
  listShifts: "GET /api/shifts",
  listDevices: "GET /api/devices",
  listStockAlerts: "GET /api/stock-alerts",
  listItemSalesReport: "GET /api/reports/item-sales",
} as const;

type Operation = keyof typeof operations;
type Client<O extends Operation> = (typeof endpoints)[O];
type AnswerOf<O extends Operation> = Answer<
  Awaited<ReturnType<Client<O>>> | ErrorBody
>;
type SentRequest<O extends Operation> = {
  // The parameters of a GET go into its address.
  body: (typeof operations)[O] extends `GET ${string}`
    ? null
    : Parameters<Client<O>> extends [infer Body, ...unknown[]]
      ? Body
      : null;
  headers: Record<string, string>;
};

type Planned<A> = A | A[] | ((url: URL) => A);

type Api = {
  /**
   * One answer serves every call. A list serves one call each, and a call after
   * its end fails the test. A function gives the answer for the address of each
   * call. A later `answer` replaces an earlier one.
   */
  answer<O extends Operation>(
    operationId: O,
    answers: Planned<AnswerOf<O>>,
  ): void;
  /** The requests sent so far, oldest first. */
  requests<O extends Operation>(operationId: O): SentRequest<O>[];
};

/** The entry of `operations` for a request, whatever its path parameters are. */
function keyOf(sent: string): string {
  const key = Object.values(operations).find((route) =>
    new RegExp(`^${route.replaceAll(/\{\w+\}/g, "[^/]+")}$`).test(sent),
  );
  return key ?? sent;
}

export const test = base.extend<{
  api: Api;
  /** A page that broke logs its error, so `isBroken` leaves out the console. */
  checkPage: (state?: { isBroken: boolean }) => Promise<void>;
  /** The key that moves the focus to the next button, link or field. */
  tab: string;
}>({
  // For every test: the preview answers what gets past this with the start page,
  // and nobody would notice the request.
  api: [
    async ({ context }, use) => {
      const answers = new Map<string, Planned<Answer<unknown>>>([
        // Every auth page asks for the session beside its form.
        [operations.getSession, fail(401, "E-110006")],
        // The sidebar asks for both names on every page behind sign-in. The
        // person has none here, so that it shows the email of the session.
        [operations.getTenant, ok(tenant())],
        [operations.getStaff, fail(403, "E-110011")],
        // The home page opens after every sign-in and finds no outlet here, and
        // nothing in the other lists.
        [operations.listOutlets, ok([], { total: 0 })],
        [operations.getSalesSummaryReport, ok(salesSummary())],
        [operations.listShifts, ok([], { hasMore: false })],
        [operations.listDevices, ok([], { total: 0 })],
        [operations.listStockAlerts, ok([], { total: 0 })],
        [operations.listItemSalesReport, ok([], { total: 0 })],
      ]);
      const sent: { key: string; body: unknown; headers: object }[] = [];
      const unanswered: string[] = [];
      let endTest = () => {};
      const testEnd = new Promise<void>((resolve) => {
        endTest = resolve;
      });

      await context.route(
        (url) => url.pathname.startsWith("/api/"),
        async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          const key = keyOf(`${request.method()} ${url.pathname}`);
          sent.push({
            key,
            body: request.postDataJSON(),
            headers: request.headers(),
          });
          const planned = answers.get(key);
          const answer = Array.isArray(planned)
            ? planned.shift()
            : typeof planned === "function"
              ? planned(url)
              : planned;
          if (!answer) unanswered.push(key);
          await Promise.race([answer?.released, testEnd]);
          await fulfill(route, answer);
        },
      );
      await use({
        answer: (operationId, planned) => {
          answers.set(
            operations[operationId],
            Array.isArray(planned) ? [...planned] : planned,
          );
        },
        requests: <O extends Operation>(operationId: O) =>
          sent
            .filter(({ key }) => key === operations[operationId])
            .map(({ body, headers }) => ({ body, headers }) as SentRequest<O>),
      });
      // An answer that comes after the page has closed is an error in Playwright.
      endTest();
      await context.unrouteAll({ behavior: "wait" });
      expect(unanswered, "API requests that no test answered").toEqual([]);
    },
    { auto: true },
  ],

  checkPage: async ({ page }, use) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const { url } = message.location();
      // The browser logs every failed request. The test chose the answers of
      // the API, so those say nothing about the page.
      const isAnswer =
        message.text().startsWith("Failed to load resource") &&
        url.includes("/api/");
      // Firefox logs each font that was still loading when the test left a page.
      const isCutOffFont = /downloadable font: .*status=2152398850/s.test(
        message.text(),
      );
      if (!isAnswer && !isCutOffFont) problems.push(`${message.text()} ${url}`);
    });
    page.on("pageerror", (error) => problems.push(error.message));

    await use(async ({ isBroken } = { isBroken: false }) => {
      await page.evaluate(() => document.fonts.ready);
      const { violations } = await new AxeBuilder({ page })
        // React Aria keeps a spoken message here for 7 seconds. It points at a
        // button, which may be gone by then.
        .exclude("[data-live-announcer]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations).toEqual([]);
      await expect(page.locator("head > title")).toHaveCount(1);
      expect(
        await page.evaluate(() => {
          const { scrollWidth, clientWidth } = document.documentElement;
          return scrollWidth - clientWidth;
        }),
        "pixels to scroll sideways",
      ).toBe(0);
      if (!isBroken) expect(problems, "console errors").toEqual([]);
    });
  },

  // Safari on a Mac skips buttons and links on Tab, unless Option is held.
  tab: async ({ browserName }, use) => {
    const isSafari = browserName === "webkit" && process.platform === "darwin";
    await use(isSafari ? "Alt+Tab" : "Tab");
  },
});

/** What every page behind sign-in shows, and no other page. */
export async function expectSignedIn(page: Page, nameOrEmail?: string) {
  await expect(
    page.getByRole("navigation", { name: "Menu utama" }),
  ).toBeVisible();
  if (nameOrEmail) await expect(page.getByText(nameOrEmail)).toBeVisible();
}

/** All that a page can leave behind in the browser, as one text to search. */
export function keptInBrowser(page: Page): Promise<string> {
  return page.evaluate(() =>
    JSON.stringify([
      location.href,
      history.state,
      document.title,
      document.cookie,
      { ...localStorage },
      { ...sessionStorage },
    ]),
  );
}

async function fulfill(route: Route, answer?: Answer<unknown>) {
  if (!answer || answer.status === null) return route.abort();
  const { status, body } = answer;
  return typeof body === "string"
    ? route.fulfill({ status, contentType: "text/html", body })
    : route.fulfill({ status, json: body });
}
