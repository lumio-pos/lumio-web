import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { renderApp } from "../../../testing/render-app.tsx";
import { session } from "../../../testing/session.ts";
import { findShell } from "../../../testing/signed-in.ts";
import { leaveSignInNotice, type SignInNotice } from "../sign-in-notice.ts";

const SESSION = "/api/auth/get-session";
const SIGN_IN = "/api/auth/sign-in/email";

const email = () => screen.getByRole("textbox", { name: "Email" });
const password = () => screen.getByLabelText("Kata sandi");
const submit = () => screen.getByRole("button", { name: /Masuk/ });

/** The server holds each answer to a sign-in until the test calls answer(). */
const sent = vi.fn<(body: unknown) => void>();
let answers: ((response: Response) => void)[];

async function answer(response: Response) {
  await waitFor(() => expect(answers).not.toHaveLength(0));
  answers.shift()?.(response);
}

beforeEach(() => {
  sent.mockClear();
  answers = [];
  apiServer.use(
    http.get(SESSION, () => fail(401, "E-110006")),
    http.post(SIGN_IN, async ({ request }) => {
      sent(await request.json());
      return new Promise<Response>((resolve) => answers.push(resolve));
    }),
  );
});

async function openPage() {
  const app = renderApp("/sign-in");
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });
  return app;
}

/** With a live session, which a page with a notice must not follow. */
async function openPageWithNotice(notice: SignInNotice) {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const app = renderApp("/");
  await findShell();
  leaveSignInNotice(app.queryClient, notice);
  await app.router.navigate({ to: "/sign-in", replace: true });
  await screen.findByRole("alert");
  return app;
}

type App = Awaited<ReturnType<typeof openPage>>;

/** Pastes, because typing every letter makes these tests slow. */
async function fillIn({ user }: App, emailText: string, passwordText: string) {
  await user.click(email());
  await user.paste(emailText);
  await user.click(password());
  await user.paste(passwordText);
}

async function signIn(app: App) {
  await fillIn(app, "siti@warungsiti.example", "kopi-tubruk-pagi");
  await app.user.keyboard("{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalled());
}

test("sends the trimmed email and the exact password once, then opens the app", async () => {
  const app = await openPage();
  const { user, router } = app;
  await fillIn(app, " siti@warungsiti.example ", " kopi tubruk ");
  await user.keyboard("{Enter}{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalled());

  expect(email()).toHaveAttribute("readonly");
  expect(password()).toHaveAttribute("readonly");
  for (const name of ["Lupa kata sandi?", "Daftar"]) {
    expect(screen.getByRole("link", { name })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  }
  await user.click(submit());
  // The session comes from the answer, so the start page asks for none.
  const asked = vi.fn(() => fail(401, "E-110006"));
  apiServer.use(http.get(SESSION, asked));
  await answer(ok(session()));

  await findShell();
  expect(sent.mock.calls).toEqual([
    [{ email: "siti@warungsiti.example", password: " kopi tubruk " }],
  ]);
  expect(asked).not.toHaveBeenCalled();
  expect(router.state.location.pathname).toBe("/");
  // Back leaves the app and not to a sign-in form that is of no use.
  expect(router.history.length).toBe(1);
});

test("two submits before the page can show the first are sent once", async () => {
  const app = await openPage();
  await fillIn(app, "siti@warungsiti.example", "kopi-tubruk-pagi");
  fireEvent.submit(password());
  fireEvent.submit(password());
  await answer(ok(session()));

  await findShell();
  expect(sent).toHaveBeenCalledOnce();
});

test("a submit that only checks the fields keeps a shown password and says nothing of loading", async () => {
  const { user } = await openPage();
  await user.click(password());
  await user.paste("kopi-tubruk-pagi");
  await user.click(
    screen.getByRole("button", { name: "Tampilkan kata sandi" }),
  );

  fireEvent.submit(password());
  // Now the fields are being checked.
  expect(submit()).toHaveAccessibleName("Masuk");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  await waitFor(() => expect(email()).toHaveFocus());
  expect(password()).toHaveAttribute("type", "text");
  expect(password()).toHaveValue("kopi-tubruk-pagi");
  expect(sent).not.toHaveBeenCalled();
});

test("a password that is only too short for a new account is sent", async () => {
  const app = await openPage();
  await app.user.click(submit());

  await waitFor(() => expect(email()).toHaveFocus());
  expect(email()).toHaveAccessibleDescription("Tulis email kamu.");
  expect(password()).toHaveAccessibleDescription("Tulis kata sandi kamu.");
  expect(sent).not.toHaveBeenCalled();

  await fillIn(app, "siti@warungsiti.example", "kopi");
  await app.user.keyboard("{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalledOnce());
});

test.each([
  {
    name: "a wrong password",
    response: () => fail(401, "E-110005"),
    text: "Email atau kata sandi salah. Coba lagi.",
  },
  {
    name: "too many attempts",
    response: () => fail(429, "E-100007", { retryAfterSeconds: 480 }),
    text: "Terlalu banyak percobaan. Tunggu 8 menit.",
  },
  {
    name: "a busy server",
    response: () => fail(429, "E-110009"),
    text: "Server sedang sibuk. Coba lagi sebentar.",
  },
])("$name asks for the password again", async ({ response, text }) => {
  const app = await openPage();
  await fillIn(app, "siti@warungsiti.example", "kopi-tubruk-pagi");
  // Not Enter in the password field, which has the focus then anyway.
  await app.user.click(submit());
  await answer(response());

  expect(await screen.findByRole("alert")).toHaveTextContent(text);
  await waitFor(() => expect(password()).toHaveFocus());
  expect(password()).toHaveValue("");
  expect(password()).not.toHaveAttribute("aria-invalid");
  expect(email()).toHaveValue("siti@warungsiti.example");

  // Nothing is marked before the next submit.
  await app.user.type(email(), "x");
  expect(password()).not.toHaveAttribute("aria-invalid");
  await app.user.type(password(), "teh-tarik{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each([
  { name: "an outage", response: () => fail(503, "E-100004") },
  { name: "no connection", response: () => HttpResponse.error() },
  {
    name: "a refused origin",
    response: () => fail(403, "E-110007"),
  },
])("$name keeps the password and the focus", async ({ response }) => {
  const app = await openPage();
  await fillIn(app, "siti@warungsiti.example", "kopi-tubruk-pagi");
  await app.user.click(submit());
  await answer(response());

  await screen.findByRole("alert");
  expect(password()).toHaveValue("kopi-tubruk-pagi");
  expect(submit()).toHaveFocus();
});

test("a notice with an email asks for the password and stays despite a live session", async () => {
  const { user, router } = await openPageWithNotice({
    kind: "session-ended",
    email: "budi@warungsiti.example",
  });

  expect(email()).toHaveValue("budi@warungsiti.example");
  expect(email()).not.toHaveAccessibleDescription();
  expect(password()).toHaveFocus();
  expect(password()).toHaveAccessibleDescription(
    "Sesi berakhir. Silakan masuk lagi.",
  );

  await user.keyboard("salah{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalled());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await answer(fail(401, "E-110005"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Email atau kata sandi salah.",
  );
  await waitFor(() => expect(password()).toHaveValue(""));
  expect(email()).toHaveValue("budi@warungsiti.example");
  expect(password()).not.toHaveAccessibleDescription();
  expect(router.state.location.pathname).toBe("/sign-in");
});

test.each([
  { kind: "account-ready", text: "Akun siap. Silakan masuk." },
  {
    kind: "password-changed",
    text: "Kata sandi baru tersimpan. Silakan masuk.",
  },
  {
    kind: "account-may-exist",
    text: "Akun kamu mungkin sudah jadi. Coba masuk dulu.",
  },
] as const)(
  "the notice $kind without an email asks for the email",
  async ({ kind, text }) => {
    await openPageWithNotice({ kind });

    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(email()).toHaveFocus();
    expect(email()).toHaveAccessibleDescription(text);
    expect(password()).not.toHaveAccessibleDescription();
  },
);

test("a signed-out person is looked up once, also after a refused password", async () => {
  const asked = vi.fn(() => fail(401, "E-110006"));
  apiServer.use(http.get(SESSION, asked));
  const app = renderApp("/");
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });

  await signIn(app);
  await answer(fail(401, "E-110005"));
  await screen.findByRole("alert");
  await app.user.type(password(), "teh-tarik{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));

  expect(asked).toHaveBeenCalledOnce();
});

test("an older session that is found while the form is sent does not open the app", async () => {
  const { released, release } = hold();
  apiServer.use(
    http.get(SESSION, async () => {
      await released;
      return ok(session({ email: "lama@warungsiti.example" }));
    }),
  );
  const app = await openPage();
  await signIn(app);

  release();
  await waitFor(() => expect(app.queryClient.isFetching()).toBe(0));
  expect(app.router.state.location.pathname).toBe("/sign-in");

  await answer(ok(session({ email: "siti@warungsiti.example" })));
  await findShell();
  expect(screen.getByText("siti@warungsiti.example")).toBeInTheDocument();
});

test("a session of somebody else does not take the place of a refused sign-in", async () => {
  const { released, release } = hold();
  const asked = vi.fn<() => void>();
  apiServer.use(
    http.get(SESSION, async () => {
      asked();
      await released;
      return ok(session({ email: "budi@warungsiti.example" }));
    }),
  );
  const app = await openPage();
  await waitFor(() => expect(asked).toHaveBeenCalledOnce());
  await signIn(app);

  await answer(fail(401, "E-110005"));
  const banner = await screen.findByRole("alert");
  release();
  // For what must not happen: lets a late session arrive and the page react.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  expect(banner).toBeInTheDocument();
  expect(banner).toHaveTextContent("Email atau kata sandi salah. Coba lagi.");
  expect(password()).toHaveFocus();
  expect(asked).toHaveBeenCalledOnce();
  expect(app.router.state.location.pathname).toBe("/sign-in");
});

test("an answer after the person left and came back opens the app", async () => {
  const app = await openPage();
  await signIn(app);
  app.router.history.push("/reset-password");
  await screen.findByRole("heading", { name: "Link sudah tidak berlaku" });
  app.router.history.back();
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });

  await answer(ok(session()));

  await findShell();
  expect(app.router.state.location.pathname).toBe("/");
});

test("an answer after the person left keeps the session and does not move them", async () => {
  const app = await openPage();
  await signIn(app);
  // The other pages for signed-out people follow a session.
  app.router.history.push("/reset-password");
  await screen.findByRole("heading", { name: "Link sudah tidak berlaku" });

  await answer(ok(session()));

  await waitFor(() =>
    expect(app.queryClient.getQueryData([SESSION])).toEqual(session()),
  );
  expect(app.router.state.location.pathname).toBe("/reset-password");
});
