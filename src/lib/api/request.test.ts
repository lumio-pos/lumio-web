import { QueryClient } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { session } from "../../testing/session.ts";
import {
  createSession,
  deleteSession,
  getGetSessionQueryOptions,
  getSession,
} from "./generated/endpoints.ts";
import {
  ApiError,
  ApiTimeoutError,
  forgetCsrfToken,
  setSessionEndedHandler,
} from "./request.ts";

const SIGN_IN = "/api/auth/sign-in/email";
const SESSION = "/api/auth/get-session";
const SIGN_OUT = "/api/auth/sign-out";

const credentials = {
  email: "siti@warungsiti.example",
  password: "kopi-tubruk-pagi",
};
const tokenA = "a".repeat(64);
const tokenB = "b".repeat(64);

const sessionEnded = vi.fn();

beforeEach(() => {
  setSessionEndedHandler(sessionEnded);
});
afterEach(() => {
  forgetCsrfToken();
  vi.useRealTimers();
});

async function signIn(csrfToken: string) {
  apiServer.use(
    http.post(SIGN_IN, () => ok(session({ csrfToken })), { once: true }),
  );
  await createSession(credentials);
}

/** Answers the next request only when the test calls the result. */
function holdAnswer(
  method: "get" | "post",
  url: string,
  answer: () => Response,
) {
  const { released, release } = hold();
  apiServer.use(
    http[method](
      url,
      async () => {
        await released;
        return answer();
      },
      { once: true },
    ),
  );
  return release;
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => expect.unreachable("the request must fail"),
    (error: unknown) => error,
  );
}

const busy = {
  code: "E-110009",
  field: "_root",
  message: "",
} as const;

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await rejection(promise);
  if (!(error instanceof ApiError)) throw error;
  return error;
}

/** Answers sign-out and resolves to the CSRF header the request carried. */
async function sentCsrfToken() {
  let header: string | null = null;
  apiServer.use(
    http.post(
      SIGN_OUT,
      ({ request }) => {
        header = request.headers.get("x-csrf-token");
        return ok(null);
      },
      { once: true },
    ),
  );
  await deleteSession();
  return header;
}

test("a success returns the envelope", async () => {
  let sent: unknown;
  apiServer.use(
    http.post(SIGN_IN, async ({ request }) => {
      sent = await request.json();
      return ok(session({ csrfToken: tokenA }));
    }),
  );

  const body = await createSession(credentials);

  expect(sent).toEqual(credentials);
  expect(body.result).toEqual(session({ csrfToken: tokenA }));
});

test("a refused sign-in is an ApiError and ends no session", async () => {
  await signIn(tokenA);
  apiServer.use(http.post(SIGN_IN, () => fail(401, "E-110005")));

  const error = await apiError(createSession(credentials));

  expect(error.status).toBe(401);
  expect(error.hasCode("E-110005")).toBe(true);
  expect(error.hasCode("E-110006")).toBe(false);
  expect(sessionEnded).not.toHaveBeenCalled();
  expect(await sentCsrfToken()).toBe(tokenA);
});

test("an error names the request field", async () => {
  apiServer.use(
    http.post(SIGN_IN, () => fail(400, "E-110001", { field: "email" })),
  );

  const error = await apiError(createSession(credentials));

  expect(error.errors).toMatchObject([{ code: "E-110001", field: "email" }]);
});

test("a code this build does not know is passed on", async () => {
  apiServer.use(
    http.post(SIGN_IN, () =>
      HttpResponse.json(
        {
          success: false,
          message: "New.",
          meta: {},
          errors: [{ code: "E-999999", field: "_root", message: "New." }],
          result: null,
        },
        { status: 409 },
      ),
    ),
  );

  const error = await apiError(createSession(credentials));

  expect(error.status).toBe(409);
  expect(error.errors[0]?.code).toBe("E-999999");
});

test("a spent budget carries the seconds to wait", async () => {
  apiServer.use(
    http.post(SIGN_IN, () => fail(429, "E-100007", { retryAfterSeconds: 30 })),
  );

  const error = await apiError(createSession(credentials));

  expect(error.status).toBe(429);
  expect(error.hasCode("E-100007")).toBe(true);
  expect(error.retryAfterSeconds).toBe(30);
});

test.each([503, 200])(
  "an HTML page with status %i is an ApiError",
  async (status) => {
    apiServer.use(
      http.get(SESSION, () => HttpResponse.html("<h1>Proxy</h1>", { status })),
    );

    const error = await apiError(getSession());

    expect(error.status).toBe(status);
    expect(error.errors).toEqual([]);
    expect(error.retryAfterSeconds).toBeUndefined();
  },
);

test.each([null, "text", { error: "Bad gateway" }])(
  "JSON that is not from the API is an ApiError: %j",
  async (body) => {
    apiServer.use(
      http.get(SESSION, () => HttpResponse.json(body, { status: 502 })),
    );

    const error = await apiError(getSession());

    expect(error.status).toBe(502);
    expect(error.errors).toEqual([]);
  },
);

test.each([
  { name: "no answer", error: new ApiError(null), expected: true },
  { name: "an outage", error: new ApiError(500, [busy]), expected: true },
  { name: "a proxy page", error: new ApiError(413), expected: true },
  { name: "a refusal", error: new ApiError(429, [busy]), expected: false },
])("$name is without a clear answer: $expected", ({ error, expected }) => {
  expect(error.isWithoutClearAnswer).toBe(expected);
});

test("a lost connection is an ApiError without a status", async () => {
  apiServer.use(http.get(SESSION, () => HttpResponse.error()));

  const error = await apiError(getSession());

  expect(error).not.toBeInstanceOf(ApiTimeoutError);
  expect(error.status).toBeNull();
  expect(error.errors).toEqual([]);
});

test("30 seconds without an answer count as no connection", async () => {
  vi.useFakeTimers();
  apiServer.use(http.get(SESSION, () => delay("infinite")));
  const settled = vi.fn();
  const failure = apiError(getSession()).finally(settled);

  await vi.advanceTimersByTimeAsync(29_999);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);

  expect(await failure).toBeInstanceOf(ApiTimeoutError);
  expect((await failure).status).toBeNull();
});

test("the 30 seconds include the body of the answer", async () => {
  vi.useFakeTimers();
  // Not through MSW: aborting a body that never ends crashes its interceptor.
  const fetchMock = vi.spyOn(globalThis, "fetch");
  onTestFinished(() => fetchMock.mockRestore());
  fetchMock.mockImplementation((_url, init) => {
    const body = new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener("abort", () =>
          controller.error(init.signal?.reason),
        );
      },
    });
    return Promise.resolve(new Response(body));
  });
  const failure = apiError(getSession());

  await vi.advanceTimersByTimeAsync(30_000);

  expect(await failure).toBeInstanceOf(ApiTimeoutError);
});

test("an abort by the caller reaches the caller unchanged", async () => {
  apiServer.use(http.get(SESSION, () => delay("infinite")));
  const controller = new AbortController();
  const failure = rejection(getSession({ signal: controller.signal }));

  controller.abort();

  expect(await failure).toBe(controller.signal.reason);
});

test("a request that is already aborted is not sent", async () => {
  const sent = vi.fn();
  apiServer.use(
    http.get(SESSION, () => {
      sent();
      return ok(session({ csrfToken: tokenA }));
    }),
  );
  const signal = AbortSignal.abort();

  expect(await rejection(getSession({ signal }))).toBe(signal.reason);
  expect(sent).not.toHaveBeenCalled();
});

test("a query works in a browser without AbortSignal.any", async () => {
  const any = vi.spyOn(AbortSignal, "any").mockImplementation(() => {
    throw new TypeError("AbortSignal.any is not a function");
  });
  onTestFinished(() => any.mockRestore());
  apiServer.use(http.get(SESSION, () => ok(session({ csrfToken: tokenA }))));

  const { result } = await new QueryClient().query(getGetSessionQueryOptions());

  expect(result.csrfToken).toBe(tokenA);
});

test("a cancelled query is not a failed query", async () => {
  apiServer.use(http.get(SESSION, () => delay("infinite")));
  const client = new QueryClient();
  const { queryKey, ...options } = getGetSessionQueryOptions();
  const failure = rejection(client.fetchQuery({ queryKey, ...options }));

  await client.cancelQueries({ queryKey });

  expect(await failure).not.toBeInstanceOf(ApiError);
  expect(client.getQueryState(queryKey)?.status).toBe("pending");
});

test("the CSRF token goes with a POST and never with a GET", async () => {
  let getHeader: string | null = "not sent";
  apiServer.use(
    http.get(SESSION, ({ request }) => {
      getHeader = request.headers.get("x-csrf-token");
      return ok(session({ csrfToken: tokenB }));
    }),
  );

  expect(await sentCsrfToken()).toBeNull();
  await signIn(tokenA);
  expect(await sentCsrfToken()).toBe(tokenA);
  await getSession();
  expect(getHeader).toBeNull();
  expect(await sentCsrfToken()).toBe(tokenB);
  forgetCsrfToken();
  expect(await sentCsrfToken()).toBeNull();
});

test("a first visit without a session ends nothing", async () => {
  apiServer.use(http.get(SESSION, () => fail(401, "E-110006")));

  const error = await apiError(getSession());

  expect(error.hasCode("E-110006")).toBe(true);
  expect(sessionEnded).not.toHaveBeenCalled();
});

test("two parallel answers end the session once", async () => {
  await signIn(tokenA);
  apiServer.use(http.get(SESSION, () => fail(401, "E-110006")));

  await Promise.all([apiError(getSession()), apiError(getSession())]);

  expect(sessionEnded).toHaveBeenCalledOnce();
  expect(await sentCsrfToken()).toBeNull();
});

test("a late answer of an old session does not end the new one", async () => {
  await signIn(tokenA);
  const answer = holdAnswer("get", SESSION, () => fail(401, "E-110006"));
  const late = apiError(getSession());
  await signIn(tokenB);

  answer();
  await late;

  expect(sessionEnded).not.toHaveBeenCalled();
  expect(await sentCsrfToken()).toBe(tokenB);
});

test("a late session answer does not replace the token of a newer sign-in", async () => {
  await signIn(tokenA);
  const answer = holdAnswer("get", SESSION, () =>
    ok(session({ csrfToken: tokenA })),
  );
  const late = getSession();
  await signIn(tokenB);

  answer();
  await late;

  expect(await sentCsrfToken()).toBe(tokenB);
});

test("a late session answer does not bring the token back after a sign-out", async () => {
  await signIn(tokenA);
  const answer = holdAnswer("get", SESSION, () =>
    ok(session({ csrfToken: tokenA })),
  );
  const late = getSession();
  forgetCsrfToken();

  answer();
  await late;

  expect(await sentCsrfToken()).toBeNull();
});

test("a sign-in counts when a session read finished during it", async () => {
  await signIn(tokenA);
  const answer = holdAnswer("post", SIGN_IN, () =>
    ok(session({ csrfToken: tokenB })),
  );
  apiServer.use(
    http.get(SESSION, () => ok(session({ csrfToken: "c".repeat(64) }))),
  );
  const signingIn = createSession(credentials);
  await getSession();

  answer();
  await signingIn;

  expect(await sentCsrfToken()).toBe(tokenB);
});

test("nothing personal reaches web storage or an error message", async () => {
  await signIn(tokenA);
  apiServer.use(http.post(SIGN_IN, () => fail(401, "E-110005")));
  const refused = await apiError(createSession(credentials));
  apiServer.use(http.post(SIGN_IN, () => HttpResponse.error()));
  const lost = await apiError(createSession(credentials));

  expect(localStorage).toHaveLength(0);
  expect(sessionStorage).toHaveLength(0);
  for (const error of [refused, lost]) {
    const text = `${String(error)} ${JSON.stringify(error)}`;
    expect(text).not.toContain(tokenA);
    expect(text).not.toContain(credentials.email);
    expect(text).not.toContain(credentials.password);
  }
});
