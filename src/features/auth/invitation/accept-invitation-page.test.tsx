import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { renderApp } from "../../../testing/render-app.tsx";
import { session } from "../../../testing/session.ts";
import { sessionQuery } from "../session.ts";

const token =
  "3f9a1c5e7b2d40869e1a7c3b5d8f02a46c9e1b7d3a5f80c2e4b6d9a1c3e5f708";
const newerToken = token.replaceAll("3", "4");
const link = `/accept-invitation#token=${token}`;

const password = () => screen.getByLabelText("Kata sandi");
const repeat = () => screen.getByLabelText("Ulangi kata sandi");
const submitButton = () =>
  screen.getByRole("button", { name: /Terima undangan/ });
const deadLink = { name: "Undangan sudah tidak berlaku" };

/** The server holds each answer until the test calls answer(). */
async function openLink() {
  const sent: unknown[] = [];
  const answers: ((response: Response) => void)[] = [];
  apiServer.use(
    http.post("/api/invitations/accept", async ({ request }) => {
      sent.push(await request.json());
      return new Promise<Response>((resolve) => answers.push(resolve));
    }),
    http.get("/api/auth/get-session", () => fail(401, "E-110006")),
  );
  const app = renderApp(link);
  await screen.findByLabelText("Kata sandi");

  async function submit(text: string) {
    await app.user.clear(password());
    await app.user.type(password(), text);
    await app.user.clear(repeat());
    await app.user.type(repeat(), `${text}{Enter}`);
  }
  async function answer(response: Response) {
    await waitFor(() => expect(answers).not.toHaveLength(0));
    answers.shift()?.(response);
  }
  async function submitAgainAfter(response: Response) {
    await answer(response);
    await screen.findByRole("alert");
    await waitFor(() => expect(repeat()).not.toHaveAttribute("readonly"));
    await app.user.type(repeat(), "{Enter}");
  }
  return { ...app, sent, answers, submit, answer, submitAgainAfter };
}

test("sends the token and the password once, then opens the sign-in page without the link", async () => {
  const { user, router, queryClient, sent, submit, answer } = await openLink();
  queryClient.setQueryData(sessionQuery.queryKey, session());
  queryClient.setQueryData(["reports"], "data of somebody else");

  await submit(" teh tawar {Enter}");
  await waitFor(() => expect(password()).toHaveAttribute("readonly"));
  await user.keyboard("{Enter}");
  await user.click(submitButton());
  await answer(ok(null));

  await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
  expect(router.history.length).toBe(1);
  expect(sent).toEqual([{ token, password: " teh tawar " }]);
  expect(queryClient.getQueryData(["reports"])).toBeUndefined();
  expect(queryClient.getQueryData(sessionQuery.queryKey)).toBeUndefined();
});

test("the session of somebody else does not open on the pages after the invitation", async () => {
  const { user, router, submit, answer } = await openLink();
  const asked = vi.fn(() => ok(session()));
  apiServer.use(http.get("/api/auth/get-session", asked));
  await submit("teh-pagi");
  await answer(ok(null));
  await screen.findByText("Akun siap. Silakan masuk.");

  await user.click(screen.getByRole("link", { name: "Daftar" }));
  await screen.findByRole("heading", { name: "Daftarkan usahamu" });
  // For what must not happen: lets a session arrive and the page react.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  expect(router.state.location.pathname).toBe("/sign-up");
  expect(asked).not.toHaveBeenCalled();
});

test("two submits at the same moment send one request", async () => {
  const { user, sent, answer, router } = await openLink();
  await user.type(password(), "teh-pagi");
  await user.type(repeat(), "teh-pagi");
  const { form } = repeat() as HTMLInputElement;

  act(() => {
    fireEvent.submit(form!);
    fireEvent.submit(form!);
  });
  await answer(ok(null));

  await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
  expect(sent).toHaveLength(1);
});

test("sends nothing while the two passwords differ, and keeps them shown", async () => {
  const { user, sent } = await openLink();
  for (const eye of screen.getAllByRole("button", { name: /^Tampilkan / })) {
    await user.click(eye);
  }
  await user.type(password(), "teh-pagi");
  await user.type(repeat(), "teh-sore");

  fireEvent.submit(repeat());
  // Now the fields are being checked.
  expect(submitButton()).toHaveAccessibleName("Terima undangan");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  await waitFor(() => expect(repeat()).toHaveAttribute("aria-invalid", "true"));
  expect(repeat()).toHaveFocus();
  expect(password()).not.toHaveAttribute("aria-invalid");
  expect(password()).toHaveAttribute("type", "text");
  expect(repeat()).toHaveAttribute("type", "text");
  expect(sent).toEqual([]);
});

test("a password the server refuses can be corrected on the same link", async () => {
  const { sent, submit, answer } = await openLink();
  await submit("teh-pagi");
  await answer(fail(400, "E-110002", { field: "password" }));

  await waitFor(() => expect(password()).toHaveFocus());
  expect(password()).toHaveAccessibleDescription(
    "Kata sandi harus 8 sampai 128 karakter.",
  );
  await waitFor(() => expect(password()).not.toHaveAttribute("readonly"));

  await submit("teh-manis");
  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]).toEqual({ token, password: "teh-manis" });
});

test.each([
  { response: () => fail(400, "E-110013", { field: "token" }), ...deadLink },
  { response: () => fail(409, "E-110014"), name: "Email ini sudah punya akun" },
])("a refused invitation shows $name", async ({ response, name }) => {
  const { user, router, submit, answer } = await openLink();
  await submit("teh-pagi");
  await answer(response());

  expect(await screen.findByRole("heading", { name })).toHaveFocus();
  expect(document.title).toBe(`${name} · Lumio`);
  expect(screen.queryByLabelText("Kata sandi")).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/accept-invitation");

  await user.click(screen.getByRole("link", { name: "Ke halaman masuk" }));
  await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
  // Replaced, so Back does not lead to the refused link.
  expect(router.history.length).toBe(1);
});

test.each([
  { name: "no answer", response: () => HttpResponse.error() },
  { name: "an outage", response: () => fail(503, "E-100004") },
  {
    name: "a success that cannot be read",
    response: () => new HttpResponse("<h1>Proxy</h1>"),
  },
])(
  "after $name, a used token means that the account may exist",
  async ({ response }) => {
    const { router, sent, submit, answer, submitAgainAfter } = await openLink();
    await submit("teh-pagi");
    await submitAgainAfter(response());
    // A clear answer in between says nothing about the lost one.
    await submitAgainAfter(fail(429, "E-110009"));
    await answer(fail(400, "E-110013", { field: "token" }));

    await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
    expect(sent).toEqual(Array(3).fill({ token, password: "teh-pagi" }));
  },
);

test("after a clear refusal, a used token is a dead link", async () => {
  const { submit, answer, submitAgainAfter } = await openLink();
  await submit("teh-pagi");
  await submitAgainAfter(fail(429, "E-110009"));
  await answer(fail(400, "E-110013", { field: "token" }));

  expect(await screen.findByRole("heading", deadLink)).toBeInTheDocument();
});

test("a second link in the same tab starts over", async () => {
  const { router, sent, submit, answer } = await openLink();
  await submit("teh-pagi");
  await waitFor(() => expect(sent).toHaveLength(1));

  act(() => router.history.push(`/accept-invitation#token=${newerToken}`));
  await waitFor(() => expect(password()).toHaveValue(""));
  await answer(ok(null));
  expect(router.state.location.hash).toBe(`token=${newerToken}`);

  await submit("teh-pagi");
  await answer(fail(400, "E-110013", { field: "token" }));
  await screen.findByRole("heading", deadLink);
  expect(sent[1]).toMatchObject({ token: newerToken });

  act(() => router.history.push(link));
  expect(await screen.findByLabelText("Kata sandi")).toHaveValue("");
});

test.each([
  { name: "success", response: () => ok(null) },
  {
    name: "used token",
    response: () => fail(400, "E-110013", { field: "token" }),
  },
])(
  "a late answer ($name) does not move a person who left the page",
  async ({ response }) => {
    const { router, queryClient, sent, submit, answer, submitAgainAfter } =
      await openLink();
    await submit("teh-pagi");
    // Without this lost answer a used token would not open the sign-in page.
    await submitAgainAfter(HttpResponse.error());
    await waitFor(() => expect(sent).toHaveLength(2));

    act(() => router.history.push("/reset-password"));
    await waitFor(() =>
      expect(screen.queryByLabelText("Ulangi kata sandi")).toBeNull(),
    );
    queryClient.setQueryData(["reports"], "data of the current session");
    await answer(response());
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(router.state.location.pathname).toBe("/reset-password");
    expect(queryClient.getQueryData(["reports"])).toBeDefined();
  },
);

test.each([
  { name: "a success", response: () => ok(null) },
  { name: "no answer", response: () => HttpResponse.error() },
])(
  "after $name that came when the person had left, a used token means that the account may exist",
  async ({ response }) => {
    const { router, sent, submit, answer } = await openLink();
    await submit("teh-pagi");
    await waitFor(() => expect(sent).toHaveLength(1));
    act(() => router.history.push("/reset-password"));
    await waitFor(() =>
      expect(screen.queryByLabelText("Ulangi kata sandi")).toBeNull(),
    );
    await answer(response());
    await new Promise((resolve) => setTimeout(resolve, 50));

    act(() => router.history.back());
    await screen.findByLabelText("Ulangi kata sandi");
    await submit("teh-pagi");
    await answer(fail(400, "E-110013", { field: "token" }));

    await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Akun kamu mungkin sudah jadi. Coba masuk dulu.",
    );
  },
);

test("a used token while an earlier try is still open means that the account may exist", async () => {
  const { router, sent, submit, answers } = await openLink();
  await submit("teh-pagi");
  await waitFor(() => expect(sent).toHaveLength(1));
  act(() => router.history.push(`/accept-invitation#token=${newerToken}`));
  await waitFor(() => expect(password()).toHaveValue(""));

  act(() => router.history.back());
  await waitFor(() => expect(router.state.location.hash).toContain(token));
  await submit("teh-pagi");
  await waitFor(() => expect(sent).toHaveLength(2));
  answers.pop()?.(fail(400, "E-110013", { field: "token" }));

  await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Akun kamu mungkin sudah jadi. Coba masuk dulu.",
  );
});
