import { lazyRouteComponent } from "@tanstack/react-router";
import { act, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test } from "vitest";
import { getSession } from "../../lib/api/generated/endpoints.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { renderApp } from "../../testing/render-app.tsx";
import { session } from "../../testing/session.ts";
import { findShell } from "../../testing/signed-in.ts";

const SESSION = "/api/auth/get-session";
const SIGN_IN = "/api/auth/sign-in/email";
const SIGN_OUT = "/api/auth/sign-out";

const siti = session();
// Works in the same outlet, so that nothing but the account differs.
const budi = session({
  accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
  email: "budi@warungsiti.example",
});

const [outletId] = siti.outletIds;
const lastPage = `/?outletId=${outletId}`;

const answerSession = (answer: () => Response) =>
  apiServer.use(http.get(SESSION, answer));

type App = ReturnType<typeof openApp>;

/** Opens an address and keeps every one that the app goes to after it. */
function openApp(url: string) {
  const app = renderApp(url);
  const visited: string[] = [];
  app.router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
    if (fromLocation) visited.push(toLocation.href);
  });
  return { ...app, visited };
}

async function openSignedIn(url: string) {
  answerSession(() => ok(siti));
  const app = openApp(url);
  await findShell();
  await waitFor(() => expect(app.router.state.status).toBe("idle"));
  return app;
}

/** Lets a request find out that the session is over. */
async function endSession() {
  answerSession(() => fail(401, "E-110006"));
  await expect(getSession()).rejects.toThrow();
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });
}

async function signOut({ user }: App, answer = () => ok(null)) {
  apiServer.use(http.post(SIGN_OUT, answer));
  answerSession(() => fail(401, "E-110006"));
  await user.click(screen.getByRole("button", { name: "Keluar" }));
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });
}

/** Signs in and resolves to the address that the app has opened then. */
async function signIn({ user, router }: App, person: typeof siti) {
  apiServer.use(http.post(SIGN_IN, () => ok(person)));
  const email = screen.getByRole("textbox", { name: "Email" });
  await user.clear(email);
  await user.click(email);
  await user.paste(person.email);
  await user.click(screen.getByLabelText("Kata sandi"));
  await user.paste("kopi-tubruk-pagi");
  answerSession(() => ok(person));
  await user.keyboard("{Enter}");
  await findShell();
  await waitFor(() => expect(router.state.status).toBe("idle"));
  return router.state.location.href;
}

test.each([lastPage, "/tidak-ada/50?cari=es+kopi#isi"])(
  "the same account comes back to %s after its session ended",
  async (url) => {
    const app = await openSignedIn(url);
    await endSession();
    expect(app.router.state.location.href).toBe("/sign-in");

    expect(await signIn(app, siti)).toBe(url);
    // Back must not lead to a sign-in form that is of no use.
    expect(app.router.history.length).toBe(1);
    expect(app.visited).toEqual(["/sign-in", url]);
  },
);

test("another account never sees the last page, and starts at the first one", async () => {
  const app = await openSignedIn(lastPage);
  await endSession();

  expect(await signIn(app, budi)).toBe("/");
  expect(app.visited).toEqual(["/sign-in", "/"]);

  // Nor does the first account get it back from the memory of the tab later.
  await endSession();
  expect(await signIn(app, siti)).toBe("/");
});

test.each([
  { name: "a finished sign-out", answer: () => ok(null) },
  {
    name: "one of a session that was over",
    answer: () => fail(401, "E-110006"),
  },
])(
  "after $name the same account starts at the first page",
  async ({ answer }) => {
    const app = await openSignedIn(lastPage);
    await signOut(app, answer);

    expect(await signIn(app, siti)).toBe("/");
  },
);

test("a sign-out also forgets the page that an earlier session ended on", async () => {
  const app = await openSignedIn(lastPage);
  await endSession();
  await signIn(app, siti);
  await signOut(app);

  expect(await signIn(app, siti)).toBe("/");
});

/** Keeps the code of a page back until the test lets it through. */
function holdPage({ router }: App, id: "/_signed-in/$" | "/reset-password") {
  const { released, release } = hold();
  const page = router.routesById[id];
  const { component } = page.options;
  onTestFinished(() => {
    page.update({ component });
  });
  page.update({
    component: lazyRouteComponent(async () => {
      await released;
      return { default: () => <h1>Page</h1> };
    }),
  });
  return release;
}

test("a session that ends while a page loads comes back to that page", async () => {
  const app = await openSignedIn(lastPage);
  const release = holdPage(app, "/_signed-in/$");
  act(() => app.router.history.push("/tidak-ada"));
  expect(app.router.state.status).toBe("pending");
  await endSession();
  release();

  expect(await signIn(app, siti)).toBe("/tidak-ada");
});

test.each([
  { name: "is open", isLoading: false },
  { name: "loads", isLoading: true },
])(
  "a session that ends while a page for signed-out people $name leaves no page to come back to",
  async ({ isLoading }) => {
    const app = await openSignedIn(lastPage);
    const release = holdPage(app, "/reset-password");
    if (!isLoading) release();
    act(() => app.router.history.push("/reset-password"));
    if (isLoading) expect(app.router.state.status).toBe("pending");
    else await screen.findByRole("heading", { name: "Page" });
    await endSession();
    release();

    expect(await signIn(app, siti)).toBe("/");
  },
);

test("nobody can tell whose page a signed-out person opened, so it is not kept", async () => {
  answerSession(() => fail(401, "E-110006"));
  const app = openApp(lastPage);
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });

  expect(await signIn(app, siti)).toBe("/");
});

test.each([
  { name: "the same account", person: siti, address: lastPage },
  { name: "another account", person: budi, address: "/" },
])(
  "a session of $name that another tab started opens $address",
  async ({ person, address }) => {
    const { router } = await openSignedIn(lastPage);
    await endSession();
    answerSession(() => ok(person));

    // The sign-in page with the notice about the end does not look for one.
    act(() => router.history.push("/forgot-password"));

    await findShell();
    await waitFor(() => expect(router.state.status).toBe("idle"));
    expect(router.state.location.href).toBe(address);
  },
);

test("the last page stands neither in the address nor in the history or the storage", async () => {
  const { router } = await openSignedIn(lastPage);
  await endSession();

  const kept = JSON.stringify([
    { ...localStorage },
    { ...sessionStorage },
    router.history.location,
    window.location.href,
    window.history.state,
  ]);
  expect(kept).not.toContain(outletId);
});
