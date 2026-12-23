import * as v from "valibot";
import { version } from "../../package.json";
import { createBrowserError } from "./api/generated/endpoints.ts";
import { ApiError } from "./api/request.ts";

// The API takes 60 reports a minute from everybody together, and an error whose
// text changes with every render would use them up alone.
const maxReports = 10;
const reported = new Set<string>();

/** Tells the API about a bug, once for each page load. */
export function reportBrowserError(error: unknown): void {
  // A failed request is no bug, and its page already says what to do.
  if (!(error instanceof Error) || error instanceof ApiError) return;
  // A schema quotes the value that it refuses, and that can be a password.
  const message =
    error instanceof v.ValiError
      ? error.name
      : `${error.name}: ${error.message}`;
  const stack = stackOf(error);
  // An extension runs in the page too, and its bugs would use up the limit.
  if (
    stack?.includes("-extension://") &&
    !stack.includes(window.location.origin)
  ) {
    return;
  }
  const key = `${message}\n${stack}`;
  if (reported.has(key) || reported.size === maxReports) return;
  reported.add(key);
  // The missing connection is mostly the reason, and no report could go out. The
  // page shows the same error again when the connection is back.
  if (!navigator.onLine) return;

  createBrowserError(
    {
      message: firstCharacters(message, 1000),
      stack: stack && firstCharacters(stack, 8000),
      pagePath: firstCharacters(window.location.pathname, 1000),
      appVersion: version,
      occurredAt: new Date().toISOString(),
    },
    // The person may reload the broken page at once.
    { keepalive: true },
  ).catch(() => {
    // Nobody is there to read that a report failed.
  });
}

function stackOf({ stack, message }: Error) {
  return (
    stack
      // Chrome begins the stack with the text of the error, the others do not.
      ?.replace(message, "")
      // A script inside the document stands there with the address of the page.
      .replace(/(https?:[^\s?#]+)[?#]\S*?(?=:\d+:\d+|\s|$)/g, "$1") ?? null
  );
}

// The API counts characters, and half of an emoji is no valid text.
function firstCharacters(text: string, count: number) {
  return Array.from(text).slice(0, count).join("");
}
