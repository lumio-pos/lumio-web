import * as v from "valibot";
import type { ErrorDetail } from "./generated/model/index.valibot.ts";

export type ErrorCode = ErrorDetail["code"];

export class ApiError extends Error {
  /** Null when no answer came: offline, DNS or timeout. */
  readonly status: number | null;
  /** Empty when the answer did not come from the API, such as a proxy page. */
  readonly errors: ErrorDetail[];
  readonly retryAfterSeconds: number | undefined;

  constructor(
    status: number | null,
    errors: ErrorDetail[] = [],
    retryAfterSeconds?: number,
  ) {
    super(
      status === null
        ? "The API request got no answer"
        : `The API request failed with status ${status}`,
    );
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  /** The server may have done what the request asked all the same. */
  get isWithoutClearAnswer(): boolean {
    return (
      this.status === null || this.status >= 500 || this.errors.length === 0
    );
  }

  hasCode(code: ErrorCode): boolean {
    return this.errors.some((error) => error.code === code);
  }
}

/** A retry of this one would make the user wait the whole time again. */
export class ApiTimeoutError extends ApiError {
  constructor() {
    super(null);
    this.name = "ApiTimeoutError";
  }
}

// Orval looks this name up in the mutator file and types the error of every hook with it.
export type ErrorType<_Body> = ApiError;

// The generated schemas reject a code or a field that a newer API adds, so this
// one checks only what the request layer reads.
const Envelope = v.object({
  success: v.boolean(),
  meta: v.object({ retryAfterSeconds: v.optional(v.number()) }),
  errors: v.array(
    v.object({
      code: v.custom<ErrorCode>((code) => typeof code === "string"),
      field: v.string(),
      message: v.string(),
    }),
  ),
});
const SessionResult = v.object({
  result: v.object({ csrfToken: v.string() }),
});

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);
const TIMEOUT_MS = 30_000;

// In memory only: the token must never reach web storage.
let csrfToken: string | null = null;
let handleSessionEnded = (): void => {};

export function setSessionEndedHandler(handler: () => void): void {
  handleSessionEnded = handler;
}

export function forgetCsrfToken(): void {
  csrfToken = null;
}

export async function request<T>(
  url: string,
  options: RequestInit,
): Promise<T> {
  const tokenAtSend = csrfToken;
  const isSafe = SAFE_METHODS.has(options.method ?? "GET");
  const headers = new Headers(options.headers);
  if (tokenAtSend !== null && !isSafe) {
    headers.set("x-csrf-token", tokenAtSend);
  }

  const { status, ok, body } = await send(url, { ...options, headers });

  const envelope = v.safeParse(Envelope, body);
  if (!envelope.success) throw new ApiError(status);
  if (!ok) {
    const { errors, meta } = envelope.output;
    const error = new ApiError(status, errors, meta.retryAfterSeconds);
    // A GET carries no token header but counts too. The comparison keeps a late
    // or second answer of an old session from ending the current one.
    if (
      status === 401 &&
      error.hasCode("E-110006") &&
      tokenAtSend !== null &&
      tokenAtSend === csrfToken
    ) {
      forgetCsrfToken();
      handleSessionEnded();
    }
    throw error;
  }

  const session = v.safeParse(SessionResult, body);
  // A sign-in always counts. A session read that was overtaken by a sign-in or a
  // sign-out must not bring its older token back.
  if (session.success && (!isSafe || tokenAtSend === csrfToken)) {
    csrfToken = session.output.result.csrfToken;
  }
  return body as T;
}

async function send(url: string, options: RequestInit) {
  const { signal } = options;
  signal?.throwIfAborted();
  // AbortSignal.any would join the two, but Safari has it only since 17.4.
  const controller = new AbortController();
  const forwardAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", forwardAbort);
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    // The body counts as part of the answer, so the timeout covers it too.
    const body = parseJson(await response.text());
    return { status: response.status, ok: response.ok, body };
  } catch (error) {
    // TanStack Query needs its own abort back unchanged.
    if (signal?.aborted) throw error;
    throw controller.signal.aborted
      ? new ApiTimeoutError()
      : new ApiError(null);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // A proxy page. The caller turns a missing body into an ApiError.
    return undefined;
  }
}
