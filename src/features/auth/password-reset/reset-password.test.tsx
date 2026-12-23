import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { renderApp } from "../../../testing/render-app.tsx";
import { session } from "../../../testing/session.ts";
import { findShell } from "../../../testing/signed-in.ts";
import { sessionQuery } from "../session.ts";

const RESET = "/api/auth/reset-password";
const token =
  "3f9a1c5e7b2d40869e1a7c3b5d8f02a46c9e1b7d3a5f80c2e4b6d9a1c3e5f708";
const newerToken = token.replaceAll("3", "4");

let sent: unknown[];
beforeEach(() => {
  sent = [];
  apiServer.use(http.get("/api/auth/get-session", () => fail(401, "E-110006")));
  answerWith(() => ok(null));
});

function answerWith(answer: () => Response | Promise<Response>) {
  apiServer.use(
    http.post(RESET, async ({ request }) => {
      sent.push(await request.json());
      return answer();
    }),
  );
}

const password = () => screen.findByLabelText("Kata sandi baru");
const deadLink = () =>
  screen.findByRole("heading", { name: "Link sudah tidak berlaku" });

async function save(user: UserEvent, value: string) {
  for (const field of [
    await password(),
    screen.getByLabelText("Ulangi kata sandi"),
  ]) {
    await user.clear(field);
    await user.click(field);
    await user.paste(value);
  }
  await user.keyboard("{Enter}");
}

async function saveFrom(link: string) {
  const app = renderApp(link);
  await save(app.user, " kopi susu ");
  return app;
}

test("sends the token and the untouched password, then opens sign-in", async () => {
  const { router } = await saveFrom(`/reset-password#token=${token}`);

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(sent).toEqual([{ token, password: " kopi susu " }]);
  expect(router.state.location.href).toBe("/sign-in");
  // Replaced, so Back does not lead to the used link.
  expect(router.history.length).toBe(1);
});

test("forgets the session that this browser had", async () => {
  const { queryClient, user } = renderApp(`/reset-password#token=${token}`);
  queryClient.setQueryData(sessionQuery.queryKey, session());
  await save(user, "kopi susu");

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(queryClient.getQueryData(sessionQuery.queryKey)).toBeUndefined();
});

test("the session of somebody else does not open on the pages after the reset", async () => {
  const asked = vi.fn(() => ok(session()));
  apiServer.use(http.get("/api/auth/get-session", asked));
  const { router, user } = await saveFrom(`/reset-password#token=${token}`);
  await screen.findByText("Kata sandi baru tersimpan. Silakan masuk.");

  await user.click(screen.getByRole("link", { name: "Lupa kata sandi?" }));
  await screen.findByRole("heading", { name: "Lupa kata sandi?" });
  await user.click(
    screen.getByRole("link", { name: "Kembali ke halaman masuk" }),
  );
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });
  // For what must not happen: lets a session arrive and the page react.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  expect(router.state.location.pathname).toBe("/sign-in");
  expect(asked).not.toHaveBeenCalled();

  // The next sign-in ends it.
  apiServer.use(http.post("/api/auth/sign-in/email", () => ok(session())));
  await user.type(screen.getByRole("textbox", { name: "Email" }), "a@b.id");
  await user.type(screen.getByLabelText("Kata sandi"), "kopi susu{Enter}");
  await findShell();
  await act(() => router.navigate({ to: "/sign-in" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

test("a submit that only checks the passwords keeps them shown and says nothing of loading", async () => {
  const { user } = renderApp(`/reset-password#token=${token}`);
  await user.type(await password(), "kopi susu");
  const repeat = screen.getByLabelText("Ulangi kata sandi");
  await user.type(repeat, "kopi soda");
  for (const eye of screen.getAllByRole("button", { name: /^Tampilkan/ })) {
    await user.click(eye);
  }

  fireEvent.submit(repeat);
  // Now the passwords are being checked.
  expect(
    screen.getByRole("button", { name: /Simpan kata sandi/ }),
  ).toHaveAccessibleName("Simpan kata sandi");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  await waitFor(() => expect(repeat).toHaveAttribute("aria-invalid", "true"));
  expect(await password()).toHaveAttribute("type", "text");
  expect(repeat).toHaveAttribute("type", "text");
  expect(sent).toEqual([]);
});

test("two submits at once send one request", async () => {
  const { user } = renderApp(`/reset-password#token=${token}`);
  for (const label of ["Kata sandi baru", "Ulangi kata sandi"]) {
    await user.click(await screen.findByLabelText(label));
    await user.paste("kopi susu");
  }
  const button = screen.getByRole("button", { name: "Simpan kata sandi" });

  // In one act, so React does not show the pending button in between.
  act(() => {
    fireEvent.submit(button);
    fireEvent.submit(button);
  });

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(sent).toHaveLength(1);
});

test.each([
  ["Minta link baru", "/forgot-password"],
  ["Kembali ke halaman masuk", "/sign-in"],
])("%s takes the dead link out of the history", async (name, path) => {
  const { router, user } = renderApp("/reset-password");
  await user.click(await screen.findByRole("link", { name }));

  await waitFor(() => expect(router.state.location.href).toBe(path));
  expect(router.history.length).toBe(1);
});

test("a link that the server refuses is dead, and a newer one in the same tab works", async () => {
  answerWith(() => fail(400, "E-110008", { field: "token" }));
  const { router } = await saveFrom(`/reset-password#token=${token}`);
  await deadLink();
  expect(document.title).toBe("Link sudah tidak berlaku · Lumio");

  act(() => router.history.push(`/reset-password#token=${newerToken}`));

  expect(await password()).toHaveValue("");
  expect(await password()).toHaveFocus();
});

test("a second try sends without the old message", async () => {
  answerWith(() => fail(503, "E-100004"));
  const { user } = await saveFrom(`/reset-password#token=${token}`);
  await screen.findByRole("alert");
  const { released, release } = hold();
  answerWith(() => released.then(() => ok(null)));

  await user.keyboard("{Enter}");

  await waitFor(() => expect(sent).toHaveLength(2));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  release();
  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
});

test("a refused password keeps the link usable", async () => {
  answerWith(() => fail(400, "E-110002", { field: "password" }));
  const { user } = await saveFrom(`/reset-password#token=${token}`);
  await waitFor(async () =>
    expect(await password()).toHaveAttribute("aria-invalid", "true"),
  );
  await waitFor(async () =>
    expect(await password()).not.toHaveAttribute("readonly"),
  );
  expect(await password()).toHaveFocus();

  answerWith(() => ok(null));
  await save(user, "teh manis");

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(sent).toHaveLength(2);
});

test.each([
  ["accepts", ok(null)],
  ["refuses", fail(400, "E-110008", { field: "token" })],
])(
  "a late answer that %s an older link does not touch the newer one",
  async (_, answer) => {
    const { released, release } = hold();
    answerWith(() => released.then(() => answer));
    const { router } = await saveFrom(`/reset-password#token=${token}`);
    await waitFor(() => expect(sent).toHaveLength(1));
    act(() => router.history.push(`/reset-password#token=${newerToken}`));
    await waitFor(async () => expect(await password()).toHaveValue(""));

    release();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(await password()).toBeInTheDocument();
    expect(router.state.location.hash).toBe(`token=${newerToken}`);
  },
);

test("a link that is refused after a second one was opened is dead on the way back", async () => {
  const { released, release } = hold();
  answerWith(() =>
    released.then(() => fail(400, "E-110008", { field: "token" })),
  );
  const { router } = await saveFrom(`/reset-password#token=${token}`);
  await waitFor(() => expect(sent).toHaveLength(1));
  act(() => router.history.push(`/reset-password#token=${newerToken}`));
  await waitFor(async () => expect(await password()).toHaveValue(""));

  release();
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  act(() => router.history.back());

  expect(await deadLink()).toHaveFocus();
  expect(sent).toHaveLength(1);
});
