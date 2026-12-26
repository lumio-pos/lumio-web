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
// The API makes one file at a time, and the next one waits up to 30 seconds
// before it begins.
const FILE_TIMEOUT_MS = 90_000;

// In memory only: the token must never reach web storage.
let csrfToken: string | null = null;
let handleSessionEnded = (): void => {};

export function setSessionEndedHandler(handler: () => void): void {
  handleSessionEnded = handler;
}

export function forgetCsrfToken(): void {
  csrfToken = null;
}

type RequestOptions = RequestInit & {
  /** Longer than usual for a body that takes long to send, such as a photo. */
  timeoutMs?: number;
};

export async function request<T>(
  url: string,
  { timeoutMs = TIMEOUT_MS, ...options }: RequestOptions,
): Promise<T> {
  const tokenAtSend = csrfToken;
  const isSafe = SAFE_METHODS.has(options.method ?? "GET");
  const headers = new Headers(options.headers);
  if (tokenAtSend !== null && !isSafe) {
    headers.set("x-csrf-token", tokenAtSend);
  }

  const answer = await send(
    url,
    { ...options, headers },
    timeoutMs,
    readAnswer,
  );
  const { ok, body } = answer;
  if (!ok || !v.is(Envelope, body)) throw toError(answer, tokenAtSend);

  const session = v.safeParse(SessionResult, body);
  // A sign-in always counts. A session read that was overtaken by a sign-in or a
  // sign-out must not bring its older token back.
  if (session.success && (!isSafe || tokenAtSend === csrfToken)) {
    csrfToken = session.output.result.csrfToken;
  }
  return body as T;
}

export type CsvFile = { name: string; content: Blob };

/** Downloads a file. A refusal or a part of a file is an ApiError. */
export async function requestCsv(
  url: string,
  signal: AbortSignal,
): Promise<CsvFile> {
  const tokenAtSend = csrfToken;
  const result = await send<Answer | CsvFile>(
    url,
    { signal },
    FILE_TIMEOUT_MS,
    async (response, stopTimer) => {
      const type = response.headers.get("content-type");
      if (!response.ok || !type?.startsWith("text/csv")) {
        return readAnswer(response);
      }
      // The rest takes as long as the size and the connection need.
      stopTimer();
      return { name: nameOf(response), content: await response.blob() };
    },
  );
  if (!("content" in result)) throw toError(result, tokenAtSend);
  // Not every browser reports a body that ended early. The API ends each record
  // with a line break, the last one too.
  const end = await result.content.slice(-2).text();
  if (end !== "\r\n") throw new ApiError(null);
  return result;
}

function nameOf({ headers }: Response): string {
  const disposition = headers.get("content-disposition") ?? "";
  return /filename="([^"]+)"/.exec(disposition)?.[1] ?? "laporan.csv";
}

type Answer = {
  status: number;
  ok: boolean;
  retryAfterSeconds: number | undefined;
  body: unknown;
};

async function readAnswer(response: Response): Promise<Answer> {
  const body = parseJson(await response.text());
  return {
    status: response.status,
    ok: response.ok,
    retryAfterSeconds: retryAfterOf(response),
    body,
  };
}

/** The body has the seconds only for a spent budget, the header has them always. */
function retryAfterOf({ headers }: Response): number | undefined {
  const seconds = Number.parseInt(headers.get("retry-after") ?? "", 10);
  return Number.isNaN(seconds) ? undefined : seconds;
}

/** Also ends the session when the answer says that there is none. */
function toError(
  { status, retryAfterSeconds, body }: Answer,
  tokenAtSend: string | null,
): ApiError {
  const envelope = v.safeParse(Envelope, body);
  if (!envelope.success) return new ApiError(status);
  const { errors } = envelope.output;
  const error = new ApiError(status, errors, retryAfterSeconds);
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
  return error;
}

async function send<Result>(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  read: (response: Response, stopTimer: () => void) => Promise<Result>,
): Promise<Result> {
  const { signal } = options;
  signal?.throwIfAborted();
  // AbortSignal.any would join the two, but Safari has it only since 17.4.
  const controller = new AbortController();
  const forwardAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", forwardAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    // The body counts as part of the answer, so the timeout covers it too.
    return await read(response, () => clearTimeout(timer));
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
