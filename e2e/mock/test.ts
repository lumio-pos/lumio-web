import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import type { Page, Request, Route } from "@playwright/test";
import type * as client from "../../src/lib/api/generated/endpoints.ts";
import type { ErrorBody } from "../../src/lib/api/generated/model/index.valibot.ts";
import { salesSummary } from "../../src/testing/sales.ts";
import type { AnswerOf } from "../../src/testing/success-body.ts";
import { tenant } from "../../src/testing/tenant.ts";
import { earlierSale } from "../../src/testing/transactions.ts";
import { fail, ok } from "./answers.ts";
import type { Answer } from "./answers.ts";

export { expect };

type Client = typeof client;
/** The client has the address of each operation in a function of its own. */
type Operation = {
  [Name in keyof Client]: Name extends `get${infer Rest}Url`
    ? Uncapitalize<Rest>
    : never;
}[keyof Client] &
  keyof Client;
/** Null for a request without one. The parameters of a read are in its path. */
type BodyOf<O extends Operation> =
  Client extends Record<
    `use${Capitalize<O>}`,
    (...args: never[]) => { variables: { data: infer Body } | undefined }
  >
    ? // A file arrives as its bytes.
      Body extends Blob
      ? Buffer
      : Body
    : null;
type SentRequest<O extends Operation> = {
  /** Such as `/api/staff?page=2&pageSize=50`. */
  path: string;
  body: BodyOf<O>;
  headers: Record<string, string>;
};

// An import would make TypeScript work out the type of the whole file.
const { paths } = JSON.parse(
  readFileSync(`${import.meta.dirname}/../../openapi.json`, "utf8"),
) as { paths: Record<string, Record<string, { operationId: string }>> };

/** What the contract has at each address, whatever its path parameters are. */
const operations = Object.entries(paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, { operationId }]) => ({
    operationId,
    method: method.toUpperCase(),
    // Every parameter named after an id is a UUID in the contract. A page that
    // sends "undefined" in its place gets no answer.
    path: new RegExp(
      `^/api${path.replaceAll(/\{\w+Id\}/g, "[\\da-f-]{36}").replaceAll(/\{\w+\}/g, "[^/]+")}$`,
    ),
  })),
);

function operationOf(method: string, path: string): string {
  const operation = operations.find(
    (each) => each.method === method && each.path.test(path),
  );
  return operation?.operationId ?? `${method} ${path}`;
}

// In place of the script of Cloudflare on the sign-up pages, so that no test
// needs its servers. Every challenge passes at once.
const turnstileScript = `{
  let callback;
  let tokens = 0;
  const pass = () => queueMicrotask(() => callback("token-" + ++tokens));
  window.turnstile = {
    render: (container, options) => {
      callback = options.callback;
      pass();
      return "widget";
    },
    reset: pass,
    remove: () => {},
  };
}`;

type Planned<A> = A | A[] | ((url: URL) => A);

type Api = {
  /**
   * One answer serves every call. A list serves one call each, and a call after
   * its end fails the test. A function gives the answer for the address of each
   * call. A later `answer` replaces an earlier one.
   */
  answer<O extends Operation>(
    operationId: O,
    answers: Planned<Answer<AnswerOf<Client[O]> | ErrorBody>>,
  ): void;
  /** The requests sent so far, oldest first. */
  requests<O extends Operation>(operationId: O): SentRequest<O>[];
};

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
      const answers = new Map<string, Planned<Answer<unknown>>>();
      const answer: Api["answer"] = (operationId, planned) => {
        answers.set(
          operationId,
          Array.isArray(planned) ? [...planned] : planned,
        );
      };
      // Every auth page asks for the session beside its form.
      answer("getSession", fail(401, "E-110006"));
      // The sidebar asks for the name of the business on every page behind
      // sign-in.
      answer("getTenant", ok(tenant()));
      // The home page opens after every sign-in and finds no outlet here, and
      // nothing in the other lists, but one sale of long ago. A business
      // without any would get its first steps there.
      answer("listOutlets", ok([], { total: 0 }));
      answer("getSalesSummaryReport", ok(salesSummary()));
      answer("listSales", ok([earlierSale], { hasMore: false }));
      answer("listShifts", ok([], { hasMore: false }));
      answer("listDevices", ok([], { total: 0 }));
      answer("listStockAlerts", ok([], { total: 0 }));
      answer("listItemSalesReport", ok([], { total: 0 }));
      // The banner of a late business asks on every page whether one is open.
      answer("listInvoices", ok([], { total: 0 }));
      // The banner of Lumio support asks on every page whether a request waits.
      answer("listSupportAccessRequests", ok([], { total: 0 }));

      const sent: { operationId: string; request: unknown }[] = [];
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
          const operationId = operationOf(request.method(), url.pathname);
          sent.push({
            operationId,
            request: {
              path: url.pathname + url.search,
              body: bodyOf(request),
              headers: request.headers(),
            },
          });
          const planned = answers.get(operationId);
          const next = Array.isArray(planned)
            ? planned.shift()
            : typeof planned === "function"
              ? planned(url)
              : planned;
          if (!next) unanswered.push(operationId);
          await Promise.race([next?.released, testEnd]);
          await fulfill(route, next);
        },
      );
      await context.route("https://challenges.cloudflare.com/**", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: turnstileScript,
        }),
      );
      await use({
        answer,
        requests: <O extends Operation>(operationId: O) =>
          sent
            .filter((each) => each.operationId === operationId)
            .map(({ request }) => request as SentRequest<O>),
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
      // WebKit settles `ready` only after the page has loaded, and a test that
      // holds code back can keep it from loading.
      await page.evaluate(async () => {
        if (document.readyState === "complete") await document.fonts.ready;
      });
      const axe = new AxeBuilder({ page })
        // React Aria keeps a spoken message here for 7 seconds. It points at a
        // button, which may be gone by then.
        .exclude("[data-live-announcer]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
      // Beside the open menu of a combo box React Aria hides the page from
      // screen readers. The focus is in the field, and leaving closes the menu.
      const openComboBox = page.locator("[role=combobox][aria-expanded=true]");
      if (await openComboBox.isVisible()) axe.disableRules("aria-hidden-focus");
      const { violations } = await axe.analyze();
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

/**
 * What every page behind sign-in shows, and no other page. A window under 1024
 * wide has a button in place of the sidebar, without the name and the email.
 */
export async function expectSignedIn(page: Page, nameOrEmail?: string) {
  await expect(
    page
      .getByRole("navigation", { name: "Menu utama" })
      .or(page.getByRole("button", { name: "Menu", exact: true })),
  ).toBeVisible();
  if (nameOrEmail) await expect(page.getByText(nameOrEmail)).toBeVisible();
}

/** What a page shows with an ellipsis. */
export async function cutTexts(page: Page): Promise<(string | null)[]> {
  await page.evaluate(() => document.fonts.ready);
  return page
    .getByRole("main")
    .locator("*")
    .evaluateAll((elements) =>
      elements
        .filter(
          (element) =>
            getComputedStyle(element).textOverflow === "ellipsis" &&
            element.scrollWidth > element.clientWidth,
        )
        .map(({ textContent }) => textContent),
    );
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

function bodyOf(request: Request): unknown {
  const isJson = request.headers()["content-type"] === "application/json";
  return isJson ? request.postDataJSON() : request.postDataBuffer();
}

async function fulfill(route: Route, answer?: Answer<unknown>) {
  if (!answer || answer.status === null) return route.abort();
  const { status, headers, body } = answer;
  return typeof body === "string"
    ? route.fulfill({ status, contentType: "text/html", body })
    : route.fulfill({ status, headers, json: body });
}
