import type { ErrorBody } from "../../src/lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../src/lib/api/request.ts";
import type { SuccessBody } from "../../src/testing/success-body.ts";

export type Answer<Body> = {
  /** Null when no answer comes. */
  status: number | null;
  /** A text is a page that does not come from the API. */
  body: Body | string;
  headers?: Record<string, string>;
  released?: Promise<void>;
};

export const noConnection: Answer<never> = { status: null, body: "" };

export const proxyPage: Answer<never> = {
  status: 502,
  body: "<!doctype html><title>502 Bad Gateway</title><h1>502 Bad Gateway</h1>",
};

export function ok<Result extends SuccessBody["result"]>(
  result: Result,
  meta: SuccessBody["meta"] = {},
) {
  return {
    status: 200,
    body: {
      success: true as const,
      message: "OK.",
      meta,
      errors: [],
      result,
    },
  };
}

export function fail(
  status: number,
  code: ErrorCode,
  {
    field = "_root",
    retryAfterSeconds,
  }: { field?: string; retryAfterSeconds?: number } = {},
): Answer<ErrorBody> {
  return {
    status,
    headers:
      retryAfterSeconds === undefined
        ? {}
        : { "Retry-After": String(retryAfterSeconds) },
    body: {
      success: false,
      message: "The request failed.",
      // As the API does: only a spent budget has the seconds in the body too.
      meta: status === 429 ? { retryAfterSeconds } : {},
      errors: [{ code, field, message: "The request failed." }],
      result: null,
    },
  };
}

/** The answer waits until the test calls `release()`. */
export function held<Body>(answer: Answer<Body>) {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ...answer, released, release };
}
