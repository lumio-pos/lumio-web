import { lazyRouteComponent } from "@tanstack/react-router";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { getSession } from "../lib/api/generated/endpoints.ts";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { forgetCsrfToken } from "../lib/api/request.ts";
import type { createAppRouter } from "../router.tsx";
import { apiServer, fail, ok } from "../testing/api-server.ts";
import { hold } from "../testing/hold.ts";
import { renderApp } from "../testing/render-app.tsx";
import { session } from "../testing/session.ts";
import { findShell } from "../testing/signed-in.ts";

const SESSION = "/api/auth/get-session";
const SIGN_OUT = "/api/auth/sign-out";

async function openShell(changes?: Partial<Session>) {
  apiServer.use(http.get(SESSION, () => ok(session(changes))));
  const app = renderApp("/");
  await findShell();
  return app;
}

/** Keeps the code of the sign-in page back until the test lets it through. */
function holdSignInPage(router: ReturnType<typeof createAppRouter>) {
  const { released, release } = hold();
  const signIn = router.routesById["/sign-in"];
  const { component } = signIn.options;
  onTestFinished(() => {
    signIn.update({ component });
  });
  signIn.update({
    component: lazyRouteComponent(async () => {
      await released;
      return { default: () => <h1>Sign-in page</h1> };
    }),
  });
  return release;
}

test("shows who is signed in beside the page", async () => {
  await openShell();

  const sidebar = within(screen.getByRole("banner"));
  expect(sidebar.getByText("siti@warungsiti.example")).toBeInTheDocument();
  expect(sidebar.getByText("Owner")).toBeInTheDocument();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(document.title).toBe("Beranda · Lumio");
});

test.each([
  { name: "both", permissions: ["reports.view", "outlets.view"], links: 1 },
  { name: "only one", permissions: ["reports.view"], links: 0 },
] as const)(
  "a role with $name of the permissions of Beranda gets $links link",
  async ({ permissions, links }) => {
    await openShell({ permissions: [...permissions] });

    expect(
      within(await findShell()).queryAllByRole("link", { name: "Beranda" }),
    ).toHaveLength(links);
  },
);

test("after a page load the first Tab reaches the skip link, which leads to the page", async () => {
  const { user } = await openShell();

  await user.tab();
  expect(screen.getByRole("link", { name: "Langsung ke isi" })).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(screen.getByRole("main")).toHaveFocus();
});

test("a page opened from another page gives its heading the focus", async () => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user } = renderApp("/tidak-ada");

  await user.click(await screen.findByRole("link"));
  await findShell();

  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test.each([
  { name: "a finished sign-out", answer: () => ok(null) },
  {
    name: "a session that was over already",
    answer: () => fail(401, "E-110006"),
  },
])("$name opens the sign-in page without a notice", async ({ answer }) => {
  const { router, user, queryClient } = await openShell();
  queryClient.setQueryData(["reports"], "data of the old session");
  let csrfToken: string | null = null;
  let isSessionRead = false;
  apiServer.use(
    http.post(SIGN_OUT, ({ request }) => {
      csrfToken = request.headers.get("x-csrf-token");
      return answer();
    }),
    http.get(SESSION, () => {
      isSessionRead = true;
      return fail(401, "E-110006");
    }),
  );

  await user.click(screen.getByRole("button", { name: "Keluar" }));

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
  expect(router.history.length).toBe(1);
  expect(csrfToken).toBe(session().csrfToken);
  // Only a sign-in page without a notice reads the session.
  await waitFor(() => expect(isSessionRead).toBe(true));
  expect(queryClient.getQueryData(["reports"])).toBeUndefined();
  expect(queryClient.getQueryData([SESSION])).toBeUndefined();
});

test("two quick presses sign out once", async () => {
  await openShell();
  const sent = vi.fn(() => ok(null));
  apiServer.use(
    http.post(SIGN_OUT, sent),
    http.get(SESSION, () => fail(401, "E-110006")),
  );

  const signOut = screen.getByRole("button", { name: "Keluar" });
  fireEvent.click(signOut);
  fireEvent.click(signOut);

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(sent).toHaveBeenCalledOnce();
});

test("a sign-out goes on when the person leaves and comes back before the answer", async () => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user, router } = renderApp("/tidak-ada");
  const homeLink = { name: "Ke halaman utama" };
  await user.click(await screen.findByRole("link", homeLink));
  const { released, release } = hold();
  const sent = vi.fn();
  apiServer.use(
    http.post(SIGN_OUT, async () => {
      sent();
      await released;
      return ok(null);
    }),
    // The sign-in page opens although nobody can check the session now.
    http.get(SESSION, () => fail(503, "E-100003")),
  );
  await user.click(await screen.findByRole("button", { name: "Keluar" }));
  router.history.back();
  await user.click(await screen.findByRole("link", homeLink));

  const signOut = await screen.findByRole("button", { name: /Keluar/ });
  expect(signOut).toHaveAccessibleName(/Memuat/);
  await user.click(signOut);
  release();

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
  expect(sent).toHaveBeenCalledOnce();
});

test.each([
  {
    name: "a sign-out",
    end: () => fireEvent.click(screen.getByRole("button", { name: "Keluar" })),
  },
  {
    name: "a refusal of the API",
    end: () => void getSession().catch(() => {}),
  },
])(
  "$name takes the shell away before the sign-in page shows",
  async ({ end }) => {
    const { router } = await openShell();
    const release = holdSignInPage(router);
    apiServer.use(
      http.post(SIGN_OUT, () => ok(null)),
      http.get(SESSION, () => fail(401, "E-110006")),
    );

    end();

    await waitFor(() =>
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByText("siti@warungsiti.example"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Memuat" })).toBeInTheDocument();
    release();
    expect(
      await screen.findByRole("heading", { name: "Sign-in page" }),
    ).toBeInTheDocument();
  },
);

test("a refusal that the session-ended handler ignores is a sign-out too", async () => {
  const { router, user } = await openShell();
  forgetCsrfToken();
  apiServer.use(
    http.post(SIGN_OUT, () => fail(401, "E-110006")),
    http.get(SESSION, () => fail(401, "E-110006")),
  );

  await user.click(screen.getByRole("button", { name: "Keluar" }));

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
});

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
  "$name keeps the person signed in, and a second try works",
  async ({ answer, text }) => {
    const { router, user } = await openShell();
    apiServer.use(http.post(SIGN_OUT, answer));

    await user.click(screen.getByRole("button", { name: "Keluar" }));

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(text);
    expect(screen.getByRole("main")).not.toContainElement(banner);
    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByText("siti@warungsiti.example")).toBeInTheDocument();

    apiServer.use(
      http.post(SIGN_OUT, () => ok(null)),
      http.get(SESSION, () => fail(401, "E-110006")),
    );
    await user.click(screen.getByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  },
);
