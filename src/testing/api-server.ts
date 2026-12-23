import { HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";
import type {
  EmptySuccessBody,
  ErrorBody,
  SessionBody,
} from "../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../lib/api/request.ts";

type SuccessBody = SessionBody | EmptySuccessBody;

/** Importing this file starts the server for the tests of the importing file. */
export const apiServer = setupServer();

beforeAll(() => apiServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => apiServer.resetHandlers());
afterAll(() => apiServer.close());

export function ok(result: SuccessBody["result"]) {
  const body = {
    success: true,
    message: "OK.",
    meta: {},
    errors: [],
    result,
  } satisfies SuccessBody;
  return HttpResponse.json(body);
}

export function fail(
  status: number,
  code: ErrorCode,
  {
    field = "_root",
    retryAfterSeconds,
  }: { field?: string; retryAfterSeconds?: number } = {},
) {
  const body: ErrorBody = {
    success: false,
    message: "The request failed.",
    meta: { retryAfterSeconds },
    errors: [{ code, field, message: "The request failed." }],
    result: null,
  };
  return HttpResponse.json(body, { status });
}
