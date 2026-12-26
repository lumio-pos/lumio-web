import type { QueryClient } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import {
  createSession,
  deleteSession,
  getSession,
} from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import type { createAppRouter } from "../../router.tsx";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { renderApp } from "../../testing/render-app.tsx";
import { session } from "../../testing/session.ts";
import { findShell } from "../../testing/signed-in.ts";
import { forgetSession, startSession } from "./session.ts";
import { leaveSignInNotice, useSignInNotice } from "./sign-in-notice.ts";

const SESSION = "/api/auth/get-session";
const SIGN_IN = "/api/auth/sign-in/email";
const SIGN_OUT = "/api/auth/sign-out";
const tokenA = "a".repeat(64);
const tokenB = "b".repeat(64);
const credentials = {
  email: "siti@warungsiti.example",
  password: "kopi-tubruk-pagi",
};

const answerSession = (answer: () => Response | Promise<Response>) =>
  apiServer.use(http.get(SESSION, answer));

/** An answer that waits until the test lets it through. */
function held(answer: () => Response) {
  const { released, release } = hold();
  const sent = vi.fn();
  return {
    release,
    sent,
    answer: async () => {
      sent();
      await released;
      return answer();
    },
  };
}

function cachedData(queryClient: QueryClient) {
  return queryClient
    .getQueryCache()
    .getAll()
    .flatMap(({ state }) => state.data ?? []);
}

function focusWindow() {
  window.dispatchEvent(new Event("visibilitychange"));
}

/** Shows what the sign-in page is told, whatever that page looks like. */
function showNoticeOnSignIn(router: ReturnType<typeof createAppRouter>) {
  const route = router.routesById["/sign-in"];
  const { component } = route.options;
  onTestFinished(() => {
    route.update({ component });
  });
  route.update({
    component: function Probe() {
      const notice = useSignInNotice();
      return <p>Notice: {notice ? JSON.stringify(notice) : "none"}</p>;
    },
  });
}

async function openStartPage() {
  answerSession(() => ok(session()));
  const app = renderApp("/");
  await findShell();
  return app;
}

/** The CSRF token that an unsafe request carries now. */
async function sentCsrfToken() {
  let header: string | null = null;
  apiServer.use(
    http.post(SIGN_OUT, ({ request }) => {
      header = request.headers.get("x-csrf-token");
      return ok(null);
    }),
  );
  await deleteSession();
  return header;
}

/**
 * Lets a held answer through. A whole request after it takes the same way, so
 * the answer has arrived when that one is done.
 */
async function deliver(late: ReturnType<typeof held>) {
  late.release();
  await sentCsrfToken();
}

test("a reload with a live session stays on the page", async () => {
  const { router } = await openStartPage();

  expect(router.state.location.pathname).toBe("/");
  expect(await screen.findByText(session().staffName)).toBeInTheDocument();
});

test("a first load without a session opens the plain sign-in page", async () => {
  answerSession(() => fail(401, "E-110006"));
  const { router } = renderApp("/");
  showNoticeOnSignIn(router);

  expect(await screen.findByText("Notice: none")).toBeInTheDocument();
  expect(router.state.location.href).toBe("/sign-in");
});

test("two late refusals of a live session end it once, with a notice", async () => {
  const { router, queryClient } = await openStartPage();
  showNoticeOnSignIn(router);
  queryClient.setQueryData(["reports"], "data of the old session");
  const navigate = vi.spyOn(router, "navigate");
  answerSession(() => fail(401, "E-110006"));

  await Promise.allSettled([getSession(), getSession()]);

  expect(
    await screen.findByText(
      'Notice: {"kind":"session-ended","email":"siti@warungsiti.example"}',
    ),
  ).toBeInTheDocument();
  expect(router.state.location.href).toBe("/sign-in");
  expect(router.history.length).toBe(1);
  expect(navigate).toHaveBeenCalledOnce();
  expect(cachedData(queryClient)).toEqual([]);
});

test("the focus of the window finds a session that ended", async () => {
  const { router, queryClient } = await openStartPage();
  showNoticeOnSignIn(router);
  answerSession(() => fail(401, "E-110006"));

  focusWindow();

  expect(await screen.findByText(/session-ended/)).toBeInTheDocument();
  expect(cachedData(queryClient)).toEqual([]);
});

test("the return of the connection finds a session that ended", async () => {
  const { router, queryClient } = await openStartPage();
  showNoticeOnSignIn(router);
  answerSession(() => HttpResponse.error());
  window.dispatchEvent(new Event("offline"));
  onTestFinished(() => {
    window.dispatchEvent(new Event("online"));
  });
  focusWindow();
  await waitFor(() =>
    expect(queryClient.getQueryState([SESSION])?.status).toBe("error"),
  );
  answerSession(() => fail(401, "E-110006"));

  window.dispatchEvent(new Event("online"));

  expect(await screen.findByText(/session-ended/)).toBeInTheDocument();
});

test("the focus of the window shows a session that changed, and no outage", async () => {
  const { queryClient } = await openStartPage();
  answerSession(() => ok(session({ staffName: "Budi Santoso" })));
  focusWindow();
  await screen.findByText("Budi Santoso");

  answerSession(() => fail(503, "E-100003"));
  focusWindow();
  await waitFor(() =>
    expect(queryClient.getQueryState([SESSION])?.status).toBe("error"),
  );

  expect(screen.getByText("Budi Santoso")).toBeInTheDocument();
});

test("a check that failed does not close the next page", async () => {
  answerSession(() => ok(session()));
  const { user, untilIdle } = renderApp("/tidak-ada");
  const homeLink = await screen.findByRole("link", { name: "Ke Beranda" });
  answerSession(() => fail(503, "E-100003"));
  focusWindow();
  await untilIdle();

  await user.click(homeLink);

  expect(
    await screen.findByRole("heading", { name: /^Selamat/ }),
  ).toBeInTheDocument();
});

test("another account leaves nothing of the last one", async () => {
  const { queryClient } = await openStartPage();
  queryClient.setQueryData(["reports"], "data of the last account");
  const lastPage = screen.getByRole("main");
  const next = session({
    accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
    staffName: "Budi Santoso",
    email: "budi@kopisenja.example",
  });
  answerSession(() => ok(next));

  focusWindow();

  await screen.findByText(next.staffName);
  expect(queryClient.getQueryData(["reports"])).toBeUndefined();
  // The page starts again, so nothing that was opened or typed in it stays.
  expect(lastPage).not.toBeInTheDocument();
  expect(screen.getByRole("main")).toBeInTheDocument();
});

test("a changed role of the same account keeps the page and its data", async () => {
  const { queryClient } = await openStartPage();
  queryClient.setQueryData(["reports"], "data of this account");
  const page = screen.getByRole("main");
  const role = { ...session().role, name: "Manager" };
  answerSession(() => ok(session({ role })));

  focusWindow();

  await screen.findByText("Manager");
  expect(queryClient.getQueryData(["reports"])).toBe("data of this account");
  expect(page).toBeInTheDocument();
});

test("a late refusal of an older session does nothing", async () => {
  const { router, queryClient } = await openStartPage();
  const late = held(() => fail(401, "E-110006"));
  answerSession(late.answer);
  const refused = getSession();
  await waitFor(() => expect(late.sent).toHaveBeenCalled());
  const next = session({ csrfToken: tokenB, email: "budi@warungsiti.example" });
  await signIn(queryClient, next);

  late.release();
  await expect(refused).rejects.toThrow();

  expect(queryClient.getQueryData([SESSION])).toEqual(next);
  expect(router.state.location.pathname).toBe("/");
  expect(await sentCsrfToken()).toBe(tokenB);
});

async function signIn(queryClient: QueryClient, result: Session) {
  apiServer.use(http.post(SIGN_IN, () => ok(result)));
  const body = await createSession(credentials);
  startSession(queryClient, body.result);
}

test("a page that is open during a sign-in shows the new session", async () => {
  const { queryClient } = await openStartPage();
  queryClient.setQueryData(["reports"], "data of the old session");
  const next = session({
    csrfToken: tokenB,
    staffName: "Budi Santoso",
    email: "budi@warungsiti.example",
  });

  await signIn(queryClient, next);

  expect(await screen.findByText(next.staffName)).toBeInTheDocument();
  expect(queryClient.getQueryData(["reports"])).toBeUndefined();
});

test("a session request that runs during sign-in brings nothing old back", async () => {
  const old = held(() => ok(session({ csrfToken: tokenA })));
  answerSession(old.answer);
  const { router, queryClient } = renderApp("/sign-in");
  await waitFor(() => expect(old.sent).toHaveBeenCalled());
  const next = session({ csrfToken: tokenB, staffName: "Budi Santoso" });

  await signIn(queryClient, next);
  await deliver(old);

  expect(await sentCsrfToken()).toBe(tokenB);
  expect(queryClient.getQueryData([SESSION])).toEqual(next);
  await router.navigate({ to: "/" });
  expect(await screen.findByText(next.staffName)).toBeInTheDocument();
});

test("a forgotten session leaves no data and no CSRF token", async () => {
  const { queryClient } = await openStartPage();

  forgetSession(queryClient);

  expect(cachedData(queryClient)).toEqual([]);
  expect(await sentCsrfToken()).toBeNull();
});

test("a session request that runs during sign-out brings nothing back", async () => {
  const { router, queryClient, user } = await openStartPage();
  const old = held(() => ok(session()));
  apiServer.use(
    http.get(SESSION, old.answer, { once: true }),
    http.get(SESSION, () => fail(401, "E-110006")),
    http.post(SIGN_OUT, () => ok(null)),
  );
  focusWindow();
  await waitFor(() => expect(old.sent).toHaveBeenCalled());

  await user.click(screen.getByRole("button", { name: "Keluar" }));
  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  await deliver(old);

  expect(await sentCsrfToken()).toBeNull();
  expect(queryClient.getQueryData([SESSION])).toBeUndefined();
  expect(router.state.location.pathname).toBe("/sign-in");
});

test.each([
  { name: "a success", answer: () => ok(null) },
  { name: "a refusal", answer: () => fail(401, "E-110006") },
])(
  "$name of a late sign-out leaves the next session alone",
  async ({ answer }) => {
    const { router, queryClient, user } = await openStartPage();
    const late = held(answer);
    apiServer.use(http.post(SIGN_OUT, late.answer));
    answerSession(() => fail(401, "E-110006"));
    await user.click(screen.getByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(late.sent).toHaveBeenCalled());
    focusWindow();
    await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
    const next = session({
      csrfToken: tokenB,
      staffName: "Budi Santoso",
      email: "budi@warungsiti.example",
    });
    await signIn(queryClient, next);
    await router.navigate({ to: "/" });
    await screen.findByText(next.staffName);

    await deliver(late);

    expect(await sentCsrfToken()).toBe(tokenB);
    expect(queryClient.getQueryData([SESSION])).toEqual(next);
    expect(router.state.location.pathname).toBe("/");
  },
);

test.each([
  {
    name: "an outage",
    answer: () => fail(503, "E-100003"),
    text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
  {
    name: "no connection",
    answer: () => HttpResponse.error(),
    text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  },
])(
  "$name during the check shows a message, and Coba lagi works",
  async ({ answer, text }) => {
    vi.mocked(console.error).mockImplementation(() => {});
    answerSession(answer);
    const { router, user } = renderApp("/");

    const heading = { name: "Lumio belum bisa dibuka" };
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("heading", heading)).toHaveFocus();
    expect(document.title).toBe("Lumio");
    expect(router.state.location.pathname).toBe("/");
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("heading", heading)).toHaveFocus();

    answerSession(() => ok(session()));
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));
    await findShell();
    // React reports the error of the check, although the page handles it.
    expect(console.error).toHaveBeenCalled();
    vi.mocked(console.error).mockClear();
  },
);

test("a check that takes longer than a second says that it loads", async () => {
  const slow = held(() => ok(session()));
  answerSession(slow.answer);
  renderApp("/");

  await waitFor(() => expect(slow.sent).toHaveBeenCalled());
  expect(screen.queryByRole("img", { name: "Memuat" })).not.toBeInTheDocument();
  expect(
    await screen.findByRole("img", { name: "Memuat" }, { timeout: 2000 }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Lumio");

  slow.release();
  await findShell();
});

test("the sign-in page shows beside a slow check and leaves when signed in", async () => {
  const slow = held(() => ok(session()));
  answerSession(slow.answer);
  const { router } = renderApp("/sign-in");
  expect(await screen.findByRole("heading")).toBeInTheDocument();
  expect(document.title).toBe("Masuk · Lumio");

  slow.release();

  await findShell();
  expect(router.state.location.pathname).toBe("/");
  expect(router.history.length).toBe(1);
});

test.each([
  { name: "no session", answer: () => fail(401, "E-110006") },
  { name: "an outage", answer: () => fail(503, "E-100003") },
  { name: "no connection", answer: () => HttpResponse.error() },
])("$name changes nothing on the sign-in page", async ({ answer }) => {
  answerSession(answer);
  const { router, queryClient } = renderApp("/sign-in");
  await waitFor(() =>
    expect(queryClient.getQueryState([SESSION])?.status).toBe("error"),
  );

  expect(screen.getByRole("heading")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/sign-in");
});

test("a sign-in page with a notice does not ask for the session", async () => {
  const { router, queryClient } = await openStartPage();
  const asked = vi.fn(() => ok(session()));
  answerSession(asked);

  forgetSession(queryClient);
  leaveSignInNotice(queryClient, { kind: "password-changed" });
  await router.navigate({ to: "/sign-in", replace: true });
  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));

  expect(queryClient.isFetching()).toBe(0);
  expect(asked).not.toHaveBeenCalled();
});

test("nothing of the session reaches storage, the URL or the history", async () => {
  const { router } = await openStartPage();
  answerSession(() => fail(401, "E-110006"));
  await Promise.allSettled([getSession()]);
  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));

  expect(localStorage).toHaveLength(0);
  const kept = JSON.stringify([
    { ...sessionStorage },
    router.history.location,
    window.location.href,
    window.history.state,
  ]);
  expect(kept).not.toContain(session().email);
  expect(kept).not.toContain(session().csrfToken);
  expect(kept).not.toContain(session().accountId);
});
