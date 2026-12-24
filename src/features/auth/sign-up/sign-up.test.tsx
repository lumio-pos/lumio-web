import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { renderApp } from "../../../testing/render-app.tsx";
import { session } from "../../../testing/session.ts";
import { findShell } from "../../../testing/signed-in.ts";
import { fakeTurnstile } from "../../../testing/turnstile.ts";

const start = Date.parse("2026-12-23T10:00:00+07:00");
const minute = 60_000;
const code = "482190";
const refusedText = "Kode salah atau sudah tidak berlaku.";

type Answer = () => Response | Promise<Response>;

// The limit of requests per address lives as long as the page, and all tests of
// this file share one page.
let testNumber = 0;
let email: string;
let challenge: ReturnType<typeof fakeTurnstile>;

beforeEach(() => {
  email = `rina${++testNumber}@contoh.id`;
  challenge = fakeTurnstile();
  window.turnstile = challenge.turnstile;
  // Only the clock stands still. Real timers let the requests go on.
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  apiServer.use(http.get("/api/auth/get-session", () => fail(401, "E-110006")));
});
afterEach(() => {
  delete window.turnstile;
  vi.useRealTimers();
});

const at = (minutes: number) => vi.setSystemTime(start + minutes * minute);

/** Answers one route in the given order, the last answer again and again. */
function answer(route: string, ...answers: [Answer, ...Answer[]]) {
  const sent: unknown[] = [];
  apiServer.use(
    http.post(route, async ({ request }) => {
      sent.push(await request.json());
      return (answers[sent.length - 1] ?? answers.at(-1)!)();
    }),
  );
  return sent;
}
const answerStart = (...answers: [Answer, ...Answer[]]) =>
  answer("/api/auth/sign-up/email", ...answers);
const answerConfirm = (...answers: [Answer, ...Answer[]]) =>
  answer("/api/auth/verify-email", ...answers);
const answerSignIn = (...answers: [Answer, ...Answer[]]) =>
  answer("/api/auth/sign-in/email", ...answers);

function held(response: () => Response) {
  const { released, release } = hold();
  return { answer: () => released.then(response), release };
}

const accepted = () => ok(null);
const wrongCode = () => fail(400, "E-110004", { field: "code" });
const outage = () => fail(503, "E-100004");
const noAnswer = () => HttpResponse.error();
const unreadable = () => new HttpResponse("<html></html>", { status: 200 });
const refusedToken = () =>
  // @ts-expect-error The types get this code with the next API release.
  fail(400, "E-110017", { field: "turnstileToken" });

const businessNameField = () =>
  screen.getByRole("textbox", { name: "Nama usaha" });
const emailField = () => screen.getByRole("textbox", { name: "Email" });
const passwordField = () => screen.getByLabelText("Kata sandi");
const codeField = () => screen.findByRole("textbox", { name: "Kode 6 angka" });
const sendCode = () => screen.getByRole("button", { name: /Kirim kode$/ });
const createAccount = () => screen.getByRole("button", { name: /Buat akun/ });
const resend = () =>
  screen.getByRole("button", { name: /Kirim (ulang|kode baru)/ });

type App = ReturnType<typeof renderApp>;

/** For what must not happen: lets the late answer arrive and the page react. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 50)));

/** Pastes the text over the old one. Typing it takes many times longer. */
async function fill(user: App["user"], field: HTMLElement, text: string) {
  await user.clear(field);
  await user.click(field);
  await user.paste(text);
}

async function fillDetails(user: App["user"]) {
  await fill(user, businessNameField(), "Kopi Senja");
  await fill(user, emailField(), email);
  await fill(user, passwordField(), "rahasia-1");
}

async function sendDigits(user: App["user"]) {
  await fill(user, await codeField(), code);
  await user.keyboard("{Enter}");
}

async function openSignUp() {
  const app = renderApp("/sign-up");
  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
  return app;
}

async function openVerify() {
  const app = await openSignUp();
  await fill(app.user, businessNameField(), " Kopi Senja ");
  await fill(app.user, emailField(), ` ${email} `);
  await fill(app.user, passwordField(), " rahasia-1 ");
  await app.user.click(sendCode());
  await codeField();
  return app;
}

async function goBack({ router }: App) {
  act(() => router.history.back());
  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
}

/** In one tick, so the page cannot show the first submit before the second. */
function submitTwice(input: HTMLElement) {
  act(() => {
    fireEvent.submit(input);
    fireEvent.submit(input);
  });
}

test("asks for a code with the email and a token, and creates the account with the rest", async () => {
  const started = answerStart(accepted);
  const confirmed = answerConfirm(accepted);
  const signedIn = answerSignIn(() => ok(session({ email })));
  const { user, router } = await openVerify();
  expect(started).toEqual([{ email, turnstileToken: "token-1" }]);

  await fill(user, await codeField(), code);
  await user.keyboard("{Enter}{Enter}");

  await findShell();
  expect(confirmed).toEqual([
    { businessName: "Kopi Senja", email, password: " rahasia-1 ", code },
  ]);
  expect(signedIn).toEqual([{ email, password: " rahasia-1 " }]);
  expect(router.state.location.pathname).toBe("/");
  // The app took the place of the code page, so Back does not open it.
  expect(router.history.length).toBe(2);
});

test("keeps the details on the way back and sends nothing while the wait runs", async () => {
  const started = answerStart(accepted);
  const { user } = await openVerify();

  await user.click(screen.getByRole("link", { name: "Ganti email" }));
  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
  expect(businessNameField()).toHaveValue("Kopi Senja");
  expect(emailField()).toHaveValue(email);
  expect(passwordField()).toHaveValue(" rahasia-1 ");

  at(0.5);
  await user.click(sendCode());
  await codeField();
  expect(started).toHaveLength(1);
  expect(resend()).toHaveAccessibleName("Kirim ulang (1:30)");

  await user.click(screen.getByRole("link", { name: "Ganti email" }));
  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
  at(2);
  await user.click(sendCode());
  await codeField();
  expect(started).toHaveLength(2);
  expect(resend()).toHaveAccessibleName("Kirim ulang (2:00)");
});

test("drops the details, but not the wait, when the person leaves the flow", async () => {
  const started = answerStart(accepted);
  const { user, router } = await openVerify();

  await act(() => router.navigate({ to: "/sign-in" }));
  await act(() => router.navigate({ to: "/sign-up" }));
  expect(passwordField()).toHaveValue("");
  expect(emailField()).toHaveValue("");

  await fillDetails(user);
  await user.click(sendCode());
  await codeField();
  expect(started).toHaveLength(1);
});

test("a late answer counts, but does not move a person who left", async () => {
  const { answer: heldAnswer, release } = held(accepted);
  const started = answerStart(accepted, heldAnswer);
  const app = await openVerify();
  const { user, router } = app;
  await user.click(screen.getByRole("link", { name: "Ganti email" }));
  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
  const otherEmail = `lain.${email}`;
  await fill(user, emailField(), otherEmail);
  await user.keyboard("{Enter}");
  await waitFor(() => expect(started).toHaveLength(2));

  act(() => router.history.back());
  await codeField();
  release();
  await settle();
  expect(router.state.location.pathname).toBe("/sign-up/verify");
  expect(screen.getByText(new RegExp(`ke ${email}\\.`))).toBeInTheDocument();

  await goBack(app);
  await fill(user, emailField(), otherEmail);
  await user.keyboard("{Enter}");
  await codeField();
  expect(started).toHaveLength(2);
});

test("a reloaded code page starts again with a banner until the next submit", async () => {
  const { user, router } = renderApp("/sign-up/verify");

  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
  expect(router.state.location.pathname).toBe("/sign-up");
  expect(screen.getByRole("alert")).toHaveTextContent("Halaman dimuat ulang.");

  await user.click(sendCode());
  await waitFor(() => expect(businessNameField()).toHaveFocus());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a person with a session goes to the app", async () => {
  apiServer.use(http.get("/api/auth/get-session", () => ok(session())));
  renderApp("/sign-up");

  await findShell();
});

test("a session found late does not stop a form that is being sent", async () => {
  const lateSession = held(() => ok(session()));
  apiServer.use(http.get("/api/auth/get-session", lateSession.answer));
  const heldStart = held(accepted);
  const started = answerStart(heldStart.answer);
  const { user, router } = await openSignUp();
  await fillDetails(user);
  await user.keyboard("{Enter}");
  await waitFor(() => expect(started).toHaveLength(1));

  lateSession.release();
  await settle();
  expect(router.state.location.pathname).toBe("/sign-up");

  heldStart.release();
  await codeField();
});

test("a signed-out person is looked up once, also after refused requests", async () => {
  const asked = vi.fn(() => fail(401, "E-110006"));
  apiServer.use(http.get("/api/auth/get-session", asked));
  const started = answerStart(noAnswer, () => fail(429, "E-100007"));
  const { user } = await openSignUp();
  await fillDetails(user);
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent("Tidak bisa");

  await user.keyboard("{Enter}");
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Terlalu sering."),
  );
  await settle();

  expect(started).toHaveLength(2);
  expect(asked).toHaveBeenCalledOnce();
});

test("two submits in one tick ask for one code", async () => {
  const started = answerStart(accepted);
  const { user, router } = await openSignUp();
  const navigated = vi.fn();
  router.subscribe("onBeforeNavigate", navigated);
  await fillDetails(user);
  submitTwice(passwordField());

  await codeField();
  expect(started).toHaveLength(1);
  // The open request is shared, so only this shows a second submit.
  expect(navigated).toHaveBeenCalledOnce();
});

test("a submit that only checks the fields keeps a shown password and says nothing of loading", async () => {
  const started = answerStart(accepted);
  const { user } = await openSignUp();
  await fill(user, passwordField(), "rahasia-1");
  await user.click(
    screen.getByRole("button", { name: "Tampilkan kata sandi" }),
  );

  fireEvent.submit(passwordField());
  // Now the fields are being checked.
  expect(sendCode()).toHaveAccessibleName("Kirim kode");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  await waitFor(() => expect(businessNameField()).toHaveFocus());
  expect(passwordField()).toHaveAttribute("type", "text");
  expect(passwordField()).toHaveValue("rahasia-1");
  expect(started).toHaveLength(0);
});

test("a refused token gets a short message, and the next try a new one", async () => {
  const started = answerStart(refusedToken, accepted);
  const { user } = await openSignUp();
  await fillDetails(user);
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Verifikasi keamanan gagal. Coba kirim lagi.",
  );

  await user.keyboard("{Enter}");
  await codeField();
  expect(started).toEqual([
    { email, turnstileToken: "token-1" },
    { email, turnstileToken: "token-2" },
  ]);
});

test("says on both pages that a box has to be ticked first", async () => {
  const started = answerStart(accepted);
  challenge.takeOver();
  const { user } = await openSignUp();
  await fillDetails(user);
  await user.click(sendCode());
  act(() => challenge.askPerson());
  const text = "Centang dulu kotak verifikasi di atas tombol, lalu kirim lagi.";
  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(started).toHaveLength(0);
  challenge.pass();
  await user.click(sendCode());
  await codeField();

  at(2);
  await waitFor(() => expect(resend()).toBeEnabled());
  expect(challenge.hasWidget()).toBe(false);
  await user.click(resend());
  act(() => challenge.askPerson());
  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(started).toHaveLength(1);
  challenge.pass();
  await user.click(resend());
  await screen.findByText("Cek email kamu. Pakai kode dari email terbaru.");
  expect(started).toHaveLength(2);
});

test("a person who left while the challenge ran can ask again", async () => {
  const started = answerStart(accepted);
  challenge.takeOver();
  const { user, router } = await openSignUp();
  await fillDetails(user);
  await user.keyboard("{Enter}");
  await act(() => router.navigate({ to: "/sign-in" }));
  await act(() => router.navigate({ to: "/sign-up" }));
  await fillDetails(user);
  await user.keyboard("{Enter}");
  challenge.pass();

  await codeField();
  expect(started).toHaveLength(1);
});

test("a refused email shows on the field", async () => {
  answerStart(() => fail(400, "E-110001", { field: "email" }));
  const { user } = await openSignUp();
  await fillDetails(user);
  await user.keyboard("{Enter}");

  await waitFor(() => expect(emailField()).toHaveFocus());
  expect(emailField()).toHaveAttribute("aria-invalid", "true");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each([
  { errorCode: "E-110001", field: "email", input: emailField },
  { errorCode: "E-110002", field: "password", input: passwordField },
  { errorCode: "E-110003", field: "businessName", input: businessNameField },
] as const)(
  "$errorCode of the second step goes back to its field",
  async ({ errorCode, field, input }) => {
    const started = answerStart(accepted);
    answerConfirm(() => fail(400, errorCode, { field }));
    const app = await openVerify();
    const { user } = app;
    await sendDigits(user);

    await screen.findByRole("heading", { name: "Daftarkan usahamu" });
    await waitFor(() => expect(input()).toHaveFocus());
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(businessNameField()).toHaveValue("Kopi Senja");

    await user.type(input(), "x");
    expect(input()).not.toHaveAttribute("aria-invalid");
    await user.keyboard("{Enter}");
    await codeField();
    expect(started).toHaveLength(field === "email" ? 2 : 1);

    await goBack(app);
    expect(input()).not.toHaveAttribute("aria-invalid");
  },
);

test("a late refusal of a field does not move a person who left", async () => {
  const { answer: heldAnswer, release } = held(() =>
    fail(400, "E-110002", { field: "password" }),
  );
  answerStart(accepted);
  const confirmed = answerConfirm(heldAnswer);
  const { user, router } = await openVerify();
  await sendDigits(user);
  await waitFor(() => expect(confirmed).toHaveLength(1));

  await act(() => router.navigate({ to: "/sign-in" }));
  release();
  await settle();
  expect(router.state.location.pathname).toBe("/sign-in");
});

test("a refused code is not sent twice and never moves the wait", async () => {
  answerStart(accepted);
  const confirmed = answerConfirm(wrongCode);
  const { user } = await openVerify();
  at(0.3);
  await fill(user, await codeField(), code);
  await user.click(createAccount());

  expect(await screen.findByRole("alert")).toHaveTextContent(refusedText);
  const input = await codeField();
  await waitFor(() => expect(input).toHaveFocus());
  expect(input).toHaveValue(code);
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(resend()).toHaveAccessibleName("Kirim kode baru (1:42)");

  await user.click(createAccount());
  expect(input).toHaveFocus();

  // A new alert, because a screen reader says nothing about one that stays.
  const spokenBefore = screen.getByRole("alert");
  await user.keyboard("{Enter}");
  expect(screen.getByRole("alert")).toHaveTextContent(refusedText);
  expect(spokenBefore).not.toBeInTheDocument();

  await user.keyboard("{Backspace}");
  expect(input).not.toHaveAttribute("aria-invalid");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(resend()).toHaveAccessibleName("Kirim kode baru (1:42)");

  await fill(user, input, code);
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(refusedText);
  expect(confirmed).toHaveLength(1);
});

test("refused digits that are sent again say nothing of loading", async () => {
  answerStart(accepted);
  const confirmed = answerConfirm(wrongCode);
  const { user } = await openVerify();
  const input = await codeField();
  await fill(user, input, code);
  await user.keyboard("{Enter}");
  await screen.findByText(refusedText);

  fireEvent.submit(input);
  expect(createAccount()).toHaveAccessibleName("Buat akun");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
  expect(input).not.toHaveAttribute("readonly");
  await settle();
  expect(confirmed).toHaveLength(1);
});

test("a refused code says nothing of loading when the focus moves to it", async () => {
  answerStart(accepted);
  answerConfirm(wrongCode);
  const { user } = await openVerify();
  await fill(user, await codeField(), code);
  const spoken: (string | null)[] = [];
  const observer = new MutationObserver((changes) => {
    for (const { target, addedNodes } of changes) {
      if (!(target instanceof Element && target.matches("[role=status]")))
        continue;
      for (const node of addedNodes) spoken.push(node.textContent);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  await user.click(createAccount());
  await screen.findByText(refusedText);
  await settle();
  observer.disconnect();

  expect(await codeField()).toHaveFocus();
  expect(spoken).toEqual([]);
});

test("two submits of a code in one tick send it once", async () => {
  answerStart(accepted);
  const confirmed = answerConfirm(accepted);
  const signedIn = answerSignIn(() => ok(session({ email })));
  const { user } = await openVerify();
  await fill(user, await codeField(), code);
  submitTwice(await codeField());

  await findShell();
  expect(confirmed).toHaveLength(1);
  expect(signedIn).toHaveLength(1);
});

test("a failed sign-in after the account was made opens the sign-in page", async () => {
  answerStart(accepted);
  answerConfirm(accepted);
  const signedIn = answerSignIn(() => fail(429, "E-110009"));
  const { user, router } = await openVerify();
  await sendDigits(user);

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
  expect(signedIn).toHaveLength(1);
});

test.each([
  { name: "no answer", lost: noAnswer },
  { name: "an outage", lost: outage },
  { name: "an answer that cannot be read", lost: unreadable },
])("after $name, a refusal of the same code signs in", async ({ lost }) => {
  answerStart(accepted);
  const confirmed = answerConfirm(lost, wrongCode);
  const signedIn = answerSignIn(() => ok(session({ email })));
  const { user } = await openVerify();
  await sendDigits(user);
  await screen.findByRole("alert");
  expect(signedIn).toHaveLength(0);
  expect(await codeField()).toHaveValue(code);

  await user.click(createAccount());

  await findShell();
  expect(confirmed).toHaveLength(2);
  expect(signedIn).toHaveLength(1);
});

test("shows the refused code when that sign-in fails, and tries it once", async () => {
  answerStart(accepted);
  answerConfirm(outage, wrongCode);
  const signedIn = answerSignIn(() => fail(401, "E-110005"));
  const app = await openVerify();
  const { user, router } = app;
  await sendDigits(user);
  await screen.findByRole("alert");
  await user.click(createAccount());

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(refusedText),
  );

  await goBack(app);
  act(() => router.history.forward());
  await sendDigits(user);
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(refusedText),
  );
  expect(signedIn).toHaveLength(1);
});

test("a busy server between a lost answer and the refusal still signs in", async () => {
  answerStart(accepted);
  answerConfirm(noAnswer, () => fail(429, "E-110009"), wrongCode);
  const signedIn = answerSignIn(() => ok(session({ email })));
  const { user } = await openVerify();
  await sendDigits(user);
  await screen.findByText(/Tidak bisa terhubung/);
  await user.click(createAccount());
  await screen.findByText("Server sedang sibuk. Coba lagi sebentar.");
  await user.click(createAccount());

  await findShell();
  expect(signedIn).toHaveLength(1);
});

test("a clear refusal of the server is no lost answer", async () => {
  answerStart(accepted);
  const confirmed = answerConfirm(() => fail(429, "E-110009"), wrongCode);
  const signedIn = answerSignIn(() => ok(session()));
  const { user } = await openVerify();
  await sendDigits(user);
  await screen.findByText("Server sedang sibuk. Coba lagi sebentar.");
  await user.click(createAccount());

  await screen.findByText(refusedText);
  expect(confirmed).toHaveLength(2);
  expect(signedIn).toHaveLength(0);
});

test("an account made after the person went back opens with the same code", async () => {
  const { answer: heldAnswer, release } = held(accepted);
  const started = answerStart(accepted);
  const confirmed = answerConfirm(heldAnswer, wrongCode);
  const signedIn = answerSignIn(() => ok(session({ email })));
  const app = await openVerify();
  const { user, router } = app;
  await sendDigits(user);
  await waitFor(() => expect(confirmed).toHaveLength(1));

  await goBack(app);
  release();
  await settle();
  expect(router.state.location.pathname).toBe("/sign-up");
  expect(signedIn).toHaveLength(0);

  await user.click(sendCode());
  await sendDigits(user);
  await findShell();
  expect(started).toHaveLength(1);
});

test("the app opens when the person went back during the sign-in", async () => {
  const { answer: heldAnswer, release } = held(() => ok(session({ email })));
  answerStart(accepted);
  answerConfirm(accepted);
  const signedIn = answerSignIn(heldAnswer);
  const app = await openVerify();
  await sendDigits(app.user);
  await waitFor(() => expect(signedIn).toHaveLength(1));

  await goBack(app);
  release();
  await findShell();
});

test("a failed sign-in does not move a person who went back", async () => {
  const { answer: heldAnswer, release } = held(noAnswer);
  answerStart(accepted);
  answerConfirm(accepted);
  const signedIn = answerSignIn(heldAnswer);
  const app = await openVerify();
  await sendDigits(app.user);
  await waitFor(() => expect(signedIn).toHaveLength(1));

  await goBack(app);
  release();
  await settle();
  expect(app.router.state.location.pathname).toBe("/sign-up");
});

test("a code that made the account works again after Back and Forward", async () => {
  const { answer: heldAnswer, release } = held(() => ok(session({ email })));
  answerStart(accepted);
  const confirmed = answerConfirm(accepted, wrongCode);
  const signedIn = answerSignIn(heldAnswer);
  const app = await openVerify();
  const { user, router } = app;
  await sendDigits(user);
  await waitFor(() => expect(signedIn).toHaveLength(1));

  await goBack(app);
  act(() => router.history.forward());
  await fill(user, await codeField(), code);
  release();
  await user.keyboard("{Enter}");
  await findShell();
  expect(confirmed).toHaveLength(2);
});

test("the same code sent again before its first answer opens the app", async () => {
  const first = held(accepted);
  const second = held(wrongCode);
  answerStart(accepted);
  const confirmed = answerConfirm(first.answer, second.answer);
  const signedIn = answerSignIn(() => ok(session({ email })));
  const app = await openVerify();
  const { user, router } = app;
  await sendDigits(user);
  await waitFor(() => expect(confirmed).toHaveLength(1));

  await goBack(app);
  act(() => router.history.forward());
  await sendDigits(user);
  await waitFor(() => expect(confirmed).toHaveLength(2));
  first.release();
  await settle();
  second.release();

  await findShell();
  expect(signedIn).toHaveLength(1);
});

test("the same code opens the app while the first answer is still missing", async () => {
  const first = held(noAnswer);
  answerStart(accepted);
  const confirmed = answerConfirm(first.answer, wrongCode);
  answerSignIn(() => ok(session({ email })));
  const app = await openVerify();
  const { user, router } = app;
  await sendDigits(user);
  await waitFor(() => expect(confirmed).toHaveLength(1));

  await goBack(app);
  act(() => router.history.forward());
  await sendDigits(user);

  await findShell();
  first.release();
});

test("a lost answer still counts after another code was refused", async () => {
  answerStart(accepted);
  answerConfirm(noAnswer, wrongCode);
  answerSignIn(() => ok(session({ email })));
  const { user } = await openVerify();
  await sendDigits(user);
  await screen.findByRole("alert");
  await fill(user, await codeField(), "111111");
  await user.keyboard("{Enter}");
  await screen.findByText(refusedText);

  await sendDigits(user);
  await findShell();
});

test("a new code clears the page and restarts the wait, three times an hour", async () => {
  const started = answerStart(accepted);
  answerConfirm(wrongCode);
  const { user } = await openVerify();
  await sendDigits(user);
  await screen.findByText(refusedText);

  at(2);
  await waitFor(() => expect(resend()).toBeEnabled());
  expect(resend()).toHaveAccessibleName("Kirim kode baru");
  await user.click(resend());

  expect(
    await screen.findByText("Cek email kamu. Pakai kode dari email terbaru."),
  ).toBeInTheDocument();
  expect(screen.queryByText(refusedText)).not.toBeInTheDocument();
  expect(await codeField()).toHaveValue("");
  expect(await codeField()).toHaveFocus();
  expect(resend()).toBeDisabled();
  expect(resend()).toHaveAccessibleName("Kirim ulang (2:00)");

  at(4);
  await waitFor(() => expect(resend()).toBeEnabled());
  await user.click(resend());
  await waitFor(() => expect(started).toHaveLength(3));
  await waitFor(() =>
    expect(resend()).toHaveAccessibleName("Kirim ulang (56:00)"),
  );
});

test("a new code asked for on an earlier visit counts for the wait", async () => {
  const { answer: heldAnswer, release } = held(accepted);
  const started = answerStart(accepted, heldAnswer);
  const app = await openVerify();
  const { user, router } = app;
  at(2);
  await waitFor(() => expect(resend()).toBeEnabled());
  await user.click(resend());
  await waitFor(() => expect(started).toHaveLength(2));

  await goBack(app);
  act(() => router.history.forward());
  await codeField();
  release();
  await settle();
  await user.click(resend());

  await screen.findByText("Cek email kamu. Pakai kode dari email terbaru.");
  expect(resend()).toHaveAccessibleName("Kirim ulang (2:00)");
  expect(started).toHaveLength(2);
});

test("a failed resend keeps the digits and the open wait", async () => {
  answerStart(accepted, () => fail(429, "E-100007", { retryAfterSeconds: 90 }));
  const { user } = await openVerify();
  await fill(user, await codeField(), "482");
  at(2);
  await waitFor(() => expect(resend()).toBeEnabled());
  await user.click(resend());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Terlalu sering. Coba lagi dalam 2 menit.",
  );
  expect(await codeField()).toHaveValue("482");
  expect(resend()).toHaveAccessibleName("Kirim ulang");
  expect(resend()).toBeEnabled();
  expect(resend()).toHaveFocus();
});

test("two presses in one tick ask for one new code", async () => {
  const started = answerStart(accepted);
  await openVerify();
  at(2);
  await waitFor(() => expect(resend()).toBeEnabled());

  act(() => {
    fireEvent.click(resend());
    fireEvent.click(resend());
  });
  await screen.findByText("Cek email kamu. Pakai kode dari email terbaru.");
  await settle();

  expect(started).toHaveLength(2);
  expect(resend()).toHaveAccessibleName("Kirim ulang (2:00)");
});

test("a new code asked for again after Back and Forward waits for the open request", async () => {
  const { answer: heldAnswer, release } = held(accepted);
  const started = answerStart(accepted, heldAnswer);
  const app = await openVerify();
  const { user, router } = app;
  at(2);
  await waitFor(() => expect(resend()).toBeEnabled());
  await user.click(resend());
  await waitFor(() => expect(started).toHaveLength(2));

  await goBack(app);
  act(() => router.history.forward());
  await codeField();
  await user.click(resend());
  await settle();
  release();
  await screen.findByText("Cek email kamu. Pakai kode dari email terbaru.");

  expect(started).toHaveLength(2);
  expect(resend()).toHaveAccessibleName("Kirim ulang (2:00)");
});
