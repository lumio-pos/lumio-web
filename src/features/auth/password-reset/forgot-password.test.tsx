import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { renderApp } from "../../../testing/render-app.tsx";
import { session } from "../../../testing/session.ts";

const REQUEST = "/api/auth/request-password-reset";
const SESSION = "/api/auth/get-session";
const minute = 60_000;

let sent: unknown[];
beforeEach(() => {
  sent = [];
  apiServer.use(http.get(SESSION, () => fail(401, "E-110006")));
  answerWith(() => ok(null));
});
afterEach(() => {
  vi.useRealTimers();
});

function answerWith(answer: () => Response | Promise<Response>) {
  apiServer.use(
    http.post(REQUEST, async ({ request }) => {
      sent.push(await request.json());
      return answer();
    }),
  );
}

const email = () => screen.findByRole("textbox", { name: "Email" });
const sentPage = () => screen.findByRole("heading", { name: "Cek email kamu" });
const resend = () => screen.getByRole("button", { name: /Kirim lagi/ });

async function fillAndSend(user: UserEvent, address: string) {
  await user.clear(await email());
  await user.paste(address);
  await user.keyboard("{Enter}");
}

/** The wait lasts longer than one page load, so every test has its own address. */
async function askForLink(address: string) {
  const app = renderApp("/forgot-password");
  await fillAndSend(app.user, address);
  return app;
}

test("sends the address and shows it on the next page", async () => {
  const { router } = await askForLink("once@contoh.id");

  await sentPage();
  expect(router.state.location.href).toBe("/forgot-password/sent");
  expect(screen.getByText(/^Kalau once@contoh\.id terdaftar/)).toBeVisible();
  expect(sent).toEqual([{ email: "once@contoh.id" }]);
});

test("a refused address shows the error on the field", async () => {
  answerWith(() => fail(400, "E-110001", { field: "email" }));
  await askForLink("refused@contoh.id");

  await waitFor(async () =>
    expect(await email()).toHaveAttribute("aria-invalid", "true"),
  );
  expect(await email()).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a submit that only checks the email says nothing of loading", async () => {
  const { user } = renderApp("/forgot-password");
  await user.type(await email(), "siti@warungsiti");

  fireEvent.submit(await email());
  // Now the email is being checked.
  expect(
    screen.getByRole("button", { name: /Kirim link/ }),
  ).toHaveAccessibleName("Kirim link");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  await waitFor(async () =>
    expect(await email()).toHaveAttribute("aria-invalid", "true"),
  );
  expect(sent).toEqual([]);
});

test("two submits at once send one request", async () => {
  const { user, router } = renderApp("/forgot-password");
  const navigated = vi.fn();
  router.subscribe("onBeforeNavigate", navigated);
  await user.type(await email(), "twice@contoh.id");
  const button = screen.getByRole("button", { name: "Kirim link" });

  // In one act, so React does not show the pending button in between.
  act(() => {
    fireEvent.submit(button);
    fireEvent.submit(button);
  });

  await sentPage();
  expect(sent).toHaveLength(1);
  // The open request is shared, so only this shows a second submit.
  expect(navigated).toHaveBeenCalledOnce();
});

test("a failed request starts no wait", async () => {
  answerWith(() => HttpResponse.error());
  const { user } = await askForLink("failed@contoh.id");
  await screen.findByRole("alert");

  answerWith(() => ok(null));
  await user.keyboard("{Enter}");

  await sentPage();
  expect(sent).toHaveLength(2);
});

test("the same address sends nothing while its wait runs, also after leaving the flow", async () => {
  const { router, user } = await askForLink("same@contoh.id");
  await sentPage();
  await act(() => router.navigate({ to: "/sign-in" }));
  await act(() => router.navigate({ to: "/forgot-password" }));

  await fillAndSend(user, "SAME@contoh.id");
  await sentPage();
  expect(sent).toHaveLength(1);

  await act(() => router.navigate({ to: "/forgot-password" }));
  await fillAndSend(user, "other@contoh.id");
  await sentPage();
  expect(sent).toHaveLength(2);
});

test("asks again after 2 minutes, and after 3 requests when the window ends", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  const start = Date.now();
  const { user } = await askForLink("again@contoh.id");
  await sentPage();
  expect(resend()).toHaveAccessibleName("Kirim lagi (2:00)");
  expect(resend()).toBeDisabled();

  for (const minutes of [2, 4]) {
    vi.setSystemTime(start + minutes * minute);
    await waitFor(() => expect(resend()).toBeEnabled());
    await user.click(resend());
    await waitFor(() => expect(resend()).toBeDisabled());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Cek email kamu. Pakai link dari email terbaru.",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  }

  expect(sent).toHaveLength(3);
  expect(resend()).toHaveAccessibleName("Kirim lagi (11:00)");
  vi.setSystemTime(start + 15 * minute);
  await waitFor(() => expect(resend()).toHaveAccessibleName("Kirim lagi"));
});

test("two presses at once ask for one more link", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  await askForLink("double@contoh.id");
  await sentPage();
  vi.setSystemTime(Date.now() + 2 * minute);
  await waitFor(() => expect(resend()).toBeEnabled());

  // In one act, so React does not show the pending button in between.
  act(() => {
    fireEvent.click(resend());
    fireEvent.click(resend());
  });

  await screen.findByRole("alert");
  expect(sent).toHaveLength(2);
  expect(resend()).toHaveAccessibleName("Kirim lagi (2:00)");
});

test("a repeat that is answered after Back and Forward still starts the wait", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  const { router, user } = await askForLink("forward@contoh.id");
  await sentPage();
  vi.setSystemTime(Date.now() + 2 * minute);
  await waitFor(() => expect(resend()).toBeEnabled());
  const { released, release } = hold();
  answerWith(() => released.then(() => ok(null)));
  await user.click(resend());
  await waitFor(() => expect(sent).toHaveLength(2));
  act(() => router.history.back());
  await email();
  act(() => router.history.forward());
  await sentPage();

  release();
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  await user.click(resend());

  await waitFor(() =>
    expect(resend()).toHaveAccessibleName("Kirim lagi (2:00)"),
  );
  expect(sent).toHaveLength(2);
});

test("a failed repeat keeps the button open", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  const { user } = await askForLink("repeat@contoh.id");
  await sentPage();
  vi.setSystemTime(Date.now() + 2 * minute);
  await waitFor(() => expect(resend()).toBeEnabled());
  answerWith(() => fail(503, "E-100004"));

  await user.click(resend());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Lumio sedang ada gangguan.",
  );
  expect(resend()).toHaveAccessibleName("Kirim lagi");
  expect(resend()).toHaveFocus();
});

test("the sent page without an address opens the form", async () => {
  const { router } = renderApp("/forgot-password/sent");

  expect(await email()).toHaveValue("");
  expect(router.state.location.pathname).toBe("/forgot-password");
  expect(router.history.length).toBe(1);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a late answer does not move a person who left, but starts the wait", async () => {
  const { released, release } = hold();
  answerWith(() => released.then(() => ok(null)));
  const { router, user } = await askForLink("left@contoh.id");
  await waitFor(() => expect(sent).toHaveLength(1));
  await act(() => router.navigate({ to: "/sign-in" }));

  release();
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(router.state.location.pathname).toBe("/sign-in");

  await act(() => router.navigate({ to: "/forgot-password" }));
  await fillAndSend(user, "left@contoh.id");
  await sentPage();
  expect(sent).toHaveLength(1);
});

test("a signed-in person goes to the start page", async () => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { router } = renderApp("/forgot-password");

  await screen.findByRole("heading", { name: "Kamu sudah masuk" });
  expect(router.history.length).toBe(1);
});

test("a session that is found while the link is asked for opens the app after the answer", async () => {
  const read = hold();
  const link = hold();
  apiServer.use(
    http.get(SESSION, () => read.released.then(() => ok(session()))),
  );
  answerWith(() => link.released.then(() => ok(null)));
  const { queryClient, router } = await askForLink("found@contoh.id");
  await waitFor(() => expect(sent).toHaveLength(1));

  read.release();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(router.state.location.pathname).toBe("/forgot-password");

  apiServer.use(http.get(SESSION, () => ok(session())));
  link.release();
  await screen.findByRole("heading", { name: "Kamu sudah masuk" });
});
