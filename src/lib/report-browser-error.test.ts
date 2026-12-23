import * as v from "valibot";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { MockInstance } from "vitest";
import { version } from "../../package.json";
import { BrowserErrorReport } from "./api/generated/model/index.valibot.ts";

let reportBrowserError: typeof import("./report-browser-error.ts").reportBrowserError;
let ApiError: typeof import("./api/request.ts").ApiError;
// A server would get the reports in any order, and nothing would tell that no
// other one comes.
let sending: MockInstance<typeof fetch>;

beforeEach(async () => {
  sending = vi
    .spyOn(window, "fetch")
    .mockResolvedValue(new Response(null, { status: 503 }));
  // A fresh copy of the module is what a page load brings.
  vi.resetModules();
  ({ reportBrowserError } = await import("./report-browser-error.ts"));
  ({ ApiError } = await import("./api/request.ts"));
});

afterEach(() => sending.mockRestore());

const reports = () =>
  sending.mock.calls.map(([, options]) =>
    v.parse(BrowserErrorReport, JSON.parse(options!.body as string)),
  );
const texts = () => reports().map(({ message }) => message);

test("tells what broke and where, without the query and the fragment", () => {
  window.history.replaceState(null, "", "/staff?search=Rina#token=a1b2");
  reportBrowserError(new TypeError("name is undefined"));

  expect(sending).toHaveBeenCalledExactlyOnceWith(
    "/api/browser-errors",
    expect.objectContaining({ method: "POST", keepalive: true }),
  );
  const [report] = reports();
  expect(report).toMatchObject({
    message: "TypeError: name is undefined",
    pagePath: "/staff",
    appVersion: version,
  });
  expect(report?.stack).toContain("report-browser-error.test.ts");
});

test("tells the same error once, also when its report failed", async () => {
  const error = new Error("Broken");
  reportBrowserError(error);
  await sending.mock.results[0]?.value;
  reportBrowserError(error);
  reportBrowserError(new Error("Broken"));

  // The second one broke in another place.
  expect(texts()).toEqual(["Error: Broken", "Error: Broken"]);
});

test("stops after ten, so that one page cannot use up the limit of the API", () => {
  for (let round = 1; round <= 12; round += 1) {
    reportBrowserError(new Error(`Broken in round ${round}`));
  }

  expect(texts()).toHaveLength(10);
});

test("leaves out failed requests and what is no error", () => {
  reportBrowserError(new ApiError(503));
  reportBrowserError("Object Not Found Matching Id:3");
  reportBrowserError(undefined);

  expect(texts()).toEqual([]);
});

test("leaves out an error without a connection, also when it comes back", () => {
  const connection = vi.spyOn(navigator, "onLine", "get");
  const error = new Error("The code of the page needs a connection");
  connection.mockReturnValue(false);
  reportBrowserError(error);
  connection.mockReturnValue(true);
  reportBrowserError(error);

  expect(texts()).toEqual([]);
  connection.mockRestore();
});

test("cuts the query and the fragment of an address in the stack", () => {
  const error = new Error("Broken");
  error.stack = [
    "Error: Broken",
    "    at onclick (https://app.lumio.test/staff?search=Rina#token=a1b2:1:9)",
    "run@https://app.lumio.test/staff?search=Rina#token=a1b2 line 4 > eval:1:9",
  ].join("\n");
  reportBrowserError(error);

  expect(reports()[0]?.stack?.split("\n").slice(1)).toEqual([
    "    at onclick (https://app.lumio.test/staff:1:9)",
    "run@https://app.lumio.test/staff line 4 > eval:1:9",
  ]);
});

test("leaves out an extension, but not a bug of the app below it", () => {
  const extension = "    at run (chrome-extension://abcdef/content.js:1:9)";
  const foreign = new Error("Broken extension");
  foreign.stack = `Error: Broken extension\n${extension}`;
  const own = new Error("Broken app");
  own.stack = `Error: Broken app\n${extension}\n    at load (${window.location.origin}/assets/index.js:1:9)`;
  reportBrowserError(foreign);
  reportBrowserError(own);

  expect(texts()).toEqual(["Error: Broken app"]);
});

test("does not repeat the value that a schema refused", () => {
  const Pin = v.pipe(v.string(), v.regex(/^\d{6}$/));
  try {
    v.parse(Pin, "48291");
  } catch (error) {
    reportBrowserError(error);
  }

  expect(texts()).toEqual(["ValiError"]);
  expect(JSON.stringify(reports())).not.toContain("48291");
});

test("cuts a long text to what the API takes, between two characters", () => {
  const error = new Error("🧾".repeat(1200));
  error.stack = "🧾".repeat(9500);
  reportBrowserError(error);

  expect(reports()).toEqual([
    expect.objectContaining({
      message: `Error: ${"🧾".repeat(993)}`,
      stack: "🧾".repeat(8000),
    }),
  ]);
});

test("cuts a long path to what the API takes", () => {
  window.history.replaceState(null, "", `/${"a".repeat(1500)}`);
  reportBrowserError(new Error("Broken"));

  expect(reports()[0]?.pagePath).toHaveLength(1000);
});
