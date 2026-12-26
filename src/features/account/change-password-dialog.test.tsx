import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openPage } from "../../testing/open-page.tsx";
import { session } from "../../testing/session.ts";

const CHANGE = "/api/auth/change-password";
const currentPassword = "kopi-tubruk-pagi";
const password = "teh-manis-sore";
const saved =
  "Kata sandi baru tersimpan. Kamu tetap masuk di sini. Perangkat lain dan aplikasi pemilik sudah keluar.";
const refused =
  "Kata sandi ini belum diterima. Cek ketikanmu. Kalau tetap gagal, tunggu 15 menit lalu coba lagi.";

const button = (name: string) => screen.getByRole("button", { name });
const opener = () => button("Ganti kata sandi");
const title = () => screen.getByRole("heading", { name: "Akun saya" });
const field = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label, { selector: "input" });
const current = () => field("Kata sandi saat ini");
const fields = () => [
  current(),
  field("Kata sandi baru"),
  field("Ulangi kata sandi"),
];
const values = () => fields().map(({ value }) => value);
const findDialog = () =>
  screen.findByRole("dialog", { name: "Ganti kata sandi" });
const untilClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Opens the page and from there the dialog. */
async function openDialog(changes?: Parameters<typeof openPage>[1]) {
  const page = openPage("/account", changes);
  await page.user.click(
    await screen.findByRole("button", { name: "Ganti kata sandi" }),
  );
  await findDialog();
  await waitFor(() => expect(current()).toHaveFocus());
  /** One field after the other, with the keyboard. */
  const fill = async (...texts: string[]) => {
    for (const [index, text] of texts.entries()) {
      const input = fields()[index];
      await page.user.clear(input);
      if (text) await page.user.type(input, text);
    }
  };
  return { ...page, fill };
}

/** Keeps what is sent. The answers come one after the other, the last one stays. */
function answerChange(...answers: (() => Response)[]) {
  const sent: { body: unknown; token: string | null }[] = [];
  apiServer.use(
    http.post(CHANGE, async ({ request }) => {
      sent.push({
        body: await request.json(),
        token: request.headers.get("x-csrf-token"),
      });
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      return answer?.();
    }),
  );
  return sent;
}

type OpenDialog = Awaited<ReturnType<typeof openDialog>>;

/** Looks through all that outlives the dialog. */
async function expectPasswordsNowhere(
  { router, queryClient }: OpenDialog,
  log: () => unknown[],
) {
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()).toEqual([]),
  );
  const places = {
    page: document.documentElement.outerHTML,
    fields: [...document.querySelectorAll("input")].map(({ value }) => value),
    address: router.history.location,
    answers: queryClient
      .getQueryCache()
      .getAll()
      .map(({ queryKey, state }) => ({ queryKey, state })),
    storage: [{ ...localStorage }, { ...sessionStorage }, document.cookie],
    log: log(),
  };
  for (const [place, content] of Object.entries(places)) {
    const text = JSON.stringify(content);
    expect(text, place).not.toContain(currentPassword);
    expect(text, place).not.toContain(password);
  }
}

/** Gives what the page has written to the console since. */
function watchConsole() {
  const spies = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level),
  );
  onTestFinished(() => void vi.restoreAllMocks());
  return () => spies.flatMap(({ mock }) => mock.calls);
}

test("changes the password and says what became of the other devices", async () => {
  const log = watchConsole();
  const sent = answerChange(() => ok(null));
  const page = await openDialog();
  const { user, router, asked, untilIdle } = page;
  expect(await findDialog()).toHaveAccessibleDescription(
    "Setelah disimpan, kamu tetap masuk di sini. Perangkat lain dan aplikasi pemilik keluar dan perlu masuk lagi.",
  );
  await untilIdle();
  asked.length = 0;

  await user.keyboard(currentPassword);
  await user.click(field("Kata sandi baru"));
  await user.keyboard(password);
  await user.click(field("Ulangi kata sandi"));
  await user.keyboard(`${password}{Enter}`);

  expect(await screen.findByRole("alert")).toHaveTextContent(saved);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
  expect(sent.map(({ body }) => body)).toEqual([
    { currentPassword, newPassword: password },
  ]);
  // The session stays as it is, so nothing is read again.
  expect(asked).toEqual([CHANGE]);
  expect(router.state.location.href).toBe("/account");
  await expectPasswordsNowhere(page, log);
});

type WayOut = {
  way: string;
  leave: (page: OpenDialog) => Promise<void> | void;
  /** What has the focus then. */
  next: () => HTMLElement;
};
const waysOut: WayOut[] = [
  {
    way: "Batal",
    leave: ({ user }) => user.click(button("Batal")),
    next: opener,
  },
  {
    way: "Escape",
    leave: ({ user }) => user.keyboard("{Escape}"),
    next: opener,
  },
  { way: "Back", leave: ({ router }) => router.history.back(), next: title },
];
test.each(waysOut)(
  "nothing of the passwords is left after a failure and $way",
  async ({ leave, next }) => {
    const log = watchConsole();
    answerChange(() => fail(503, "E-100004"));
    const page = await openDialog();
    await page.fill(currentPassword, password, password);
    await page.user.click(button("Tampilkan kata sandi baru"));
    await page.user.click(button("Simpan kata sandi"));
    await screen.findByRole("alert");
    expect(values()).toEqual([currentPassword, password, password]);

    await leave(page);

    await untilClosed();
    await waitFor(() => expect(next()).toHaveFocus());
    await expectPasswordsNowhere(page, log);

    await page.user.click(opener());
    await findDialog();
    expect(values()).toEqual(["", "", ""]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

test("a wrong current password says so at its field and signs nobody out", async () => {
  const sent = answerChange(
    () => fail(400, "E-110010", { field: "currentPassword" }),
    () => ok(null),
  );
  const { user, router, asked, untilIdle, fill } = await openDialog();
  await untilIdle();
  asked.length = 0;
  await fill("kopi-tubruk-sore", password, password);

  await user.click(button("Simpan kata sandi"));

  await waitFor(() => expect(current()).toHaveFocus());
  expect(current()).toHaveAccessibleDescription(refused);
  expect(current()).toBeInvalid();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(values()).toEqual(["kopi-tubruk-sore", password, password]);
  expect(asked).toEqual([CHANGE]);
  expect(router.state.location.href).toBe("/account?dialog=change-password");

  await user.clear(current());
  await user.keyboard(`${currentPassword}{Enter}`);

  expect(await screen.findByRole("alert")).toHaveTextContent(saved);
  expect(sent[1].body).toEqual({ currentPassword, newPassword: password });
});

test("after a lost answer, a refusal says that the new password may count already", async () => {
  answerChange(
    () => HttpResponse.error(),
    () => fail(400, "E-110010", { field: "currentPassword" }),
  );
  const { user, fill } = await openDialog();
  await fill(currentPassword, password, password);

  await user.click(button("Simpan kata sandi"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  await user.click(button("Simpan kata sandi"));

  await waitFor(() =>
    expect(current()).toHaveAccessibleDescription(
      "Kata sandi ini belum diterima. Mungkin kata sandi baru sudah tersimpan tadi. Untuk memastikan, keluar lalu masuk dengan kata sandi baru.",
    ),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a lost answer still counts when the dialog opens again, until a save", async () => {
  const refuse = () => fail(400, "E-110010", { field: "currentPassword" });
  answerChange(
    () => HttpResponse.error(),
    refuse,
    () => ok(null),
    refuse,
  );
  const { user, fill } = await openDialog();
  const save = async () => {
    await fill(currentPassword, password, password);
    await user.click(button("Simpan kata sandi"));
  };
  await save();
  await screen.findByRole("alert");
  await user.click(button("Batal"));
  await untilClosed();

  await user.click(opener());
  await save();
  await waitFor(() =>
    expect(current()).toHaveAccessibleDescription(
      /Mungkin kata sandi baru sudah tersimpan tadi/,
    ),
  );
  await save();
  await untilClosed();

  await user.click(opener());
  await save();
  await waitFor(() => expect(current()).toHaveAccessibleDescription(refused));
});

test("an answer after the end of the session leaves the person where they are", async () => {
  const answer = hold();
  apiServer.use(
    http.post(CHANGE, async () => {
      await answer.released;
      return ok(null);
    }),
  );
  const { user, router, queryClient, fill } = await openDialog();
  await fill(currentPassword, password, password);
  await user.click(button("Simpan kata sandi"));
  apiServer.use(http.get("/api/auth/get-session", () => fail(401, "E-110006")));
  window.dispatchEvent(new Event("visibilitychange"));
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });
  const { location } = router.history;

  answer.release();
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()).toEqual([]),
  );
  expect(router.history.location).toBe(location);
});

test("a new password that the server refuses is marked", async () => {
  answerChange(() => fail(400, "E-110002", { field: "newPassword" }));
  const { user, fill } = await openDialog();
  await fill(currentPassword, password, password);

  await user.click(button("Simpan kata sandi"));

  const newField = field("Kata sandi baru");
  await waitFor(() => expect(newField).toHaveFocus());
  expect(newField).toHaveAccessibleDescription("Pakai 8 sampai 128 karakter.");
});

test.each([
  {
    cause: "too many tries",
    answer: () => fail(429, "E-100007", { retryAfterSeconds: 700 }),
    text: "Terlalu banyak percobaan. Tunggu 12 menit.",
  },
  {
    cause: "a busy server",
    answer: () => fail(429, "E-110009"),
    text: "Server sedang sibuk. Coba lagi sebentar.",
  },
  {
    cause: "an outage",
    answer: () => fail(503, "E-100004"),
    text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
  {
    cause: "a request of the wrong shape",
    answer: () => fail(400, "E-100005"),
    text: "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
  },
])(
  "$cause stands above the fields and keeps them",
  async ({ answer, text }) => {
    answerChange(answer);
    const { user, fill } = await openDialog();
    await fill(currentPassword, password, password);

    await user.click(button("Simpan kata sandi"));

    const dialog = within(await findDialog());
    expect(await dialog.findByRole("alert")).toHaveTextContent(text);
    expect(values()).toEqual([currentPassword, password, password]);
    expect(button("Simpan kata sandi")).toBeEnabled();
  },
);

test("a second try works when another tab has changed the token", async () => {
  const sent = answerChange(
    () => fail(403, "E-110007"),
    () => ok(null),
  );
  const { user, fill } = await openDialog();
  await fill(currentPassword, password, password);
  const csrfToken = "b".repeat(64);
  apiServer.use(
    http.get("/api/auth/get-session", () => ok(session({ csrfToken }))),
  );

  await user.click(button("Simpan kata sandi"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Kata sandi belum tersimpanCoba sekali lagi.",
  );
  await user.click(button("Simpan kata sandi"));
  await untilClosed();
  expect(sent.map(({ token }) => token)).toEqual(["a".repeat(64), csrfToken]);
});

test("checks the fields at the first press and then with every change", async () => {
  const sent = answerChange(() => ok(null));
  const { user, fill } = await openDialog();

  await user.click(button("Simpan kata sandi"));

  expect(current()).toHaveFocus();
  expect(current()).toHaveAccessibleDescription(
    "Tulis kata sandi yang sekarang.",
  );
  expect(field("Kata sandi baru")).toHaveAccessibleDescription(
    "Terlalu pendek. Pakai 8 sampai 128 karakter.",
  );
  expect(field("Ulangi kata sandi")).toHaveAccessibleDescription(
    "Belum sama dengan kata sandi baru.",
  );

  await fill("k", "🍵".repeat(7), "🍵".repeat(7));
  expect(current()).toBeValid();
  expect(field("Kata sandi baru")).toHaveAccessibleDescription(
    "Terlalu pendek. Pakai 8 sampai 128 karakter.",
  );
  expect(field("Ulangi kata sandi")).toBeValid();

  await user.click(field("Kata sandi baru"));
  await user.clear(field("Kata sandi baru"));
  await user.paste("k".repeat(129));
  expect(field("Kata sandi baru")).toHaveAccessibleDescription(
    "Terlalu panjang. Pakai 8 sampai 128 karakter.",
  );

  // Blanks count, and so does a letter that takes two units in memory.
  await fill("k", " 🍵 teh ", " 🍵 teh");
  expect(field("Kata sandi baru")).toHaveAccessibleDescription(
    "Terlalu pendek. Pakai 8 sampai 128 karakter.",
  );
  await fill("k", " 🍵 teh  ", " 🍵 teh ");
  expect(field("Kata sandi baru")).toHaveAccessibleDescription(
    "Minimal 8 karakter.",
  );
  expect(field("Ulangi kata sandi")).toHaveAccessibleDescription(
    "Belum sama dengan kata sandi baru.",
  );
  expect(sent).toEqual([]);

  await user.click(field("Ulangi kata sandi"));
  await user.keyboard(" {Enter}");

  await untilClosed();
  expect(sent.map(({ body }) => body)).toEqual([
    { currentPassword: "k", newPassword: " 🍵 teh  " },
  ]);
});

test("while it sends, nothing closes, nothing changes and nothing goes twice", async () => {
  const answer = hold();
  let count = 0;
  apiServer.use(
    http.post(CHANGE, async () => {
      count += 1;
      await answer.released;
      return ok(null);
    }),
  );
  const { user, fill } = await openDialog();
  await fill(currentPassword, password, password);
  await user.click(button("Tampilkan kata sandi baru"));
  expect(field("Kata sandi baru")).toHaveAttribute("type", "text");
  await user.click(field("Ulangi kata sandi"));

  await user.keyboard("{Enter}{Enter}");
  await user.keyboard("{Escape}xyz");

  expect(button("Batal")).toBeDisabled();
  expect(values()).toEqual([currentPassword, password, password]);
  expect(field("Kata sandi baru")).toHaveAttribute("type", "password");
  for (const input of fields()) expect(input).toHaveAttribute("readonly");

  answer.release();
  await untilClosed();
  expect(count).toBe(1);
});

test("the message goes with its button, and before the next change", async () => {
  answerChange(() => ok(null));
  const { user, fill } = await openDialog();
  const save = async () => {
    await fill(currentPassword, password, password);
    await user.click(button("Simpan kata sandi"));
    return screen.findByRole("alert");
  };
  await save();

  await user.click(button("Tutup"));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(title()).toHaveFocus();

  await user.click(opener());
  await findDialog();
  await save();
  await user.click(opener());
  await user.click(button("Batal"));
  await untilClosed();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("opens by its address, for every role and in a business that may only read", async () => {
  const sent = answerChange(() => ok(null));
  const { user, router } = openPage("/account?dialog=change-password", {
    permissions: [],
    subscriptionStatus: {
      ...session().subscriptionStatus,
      state: "read_only",
      sellingAllowed: false,
    },
  });
  await findDialog();

  await user.click(button("Batal"));

  await untilClosed();
  expect(router.state.location.href).toBe("/account");
  expect(router.history.canGoBack()).toBe(false);
  await waitFor(() => expect(title()).toHaveFocus());

  await user.click(opener());
  await findDialog();
  await user.type(current(), currentPassword);
  await user.type(field("Kata sandi baru"), password);
  await user.type(field("Ulangi kata sandi"), password);
  await user.click(button("Simpan kata sandi"));

  expect(await screen.findByRole("alert")).toHaveTextContent(saved);
  expect(sent).toHaveLength(1);
  expect(router.state.location.href).toBe("/account");
  expect(router.history.canGoBack()).toBe(false);
});

test("an address with another dialog opens the page alone", async () => {
  const { router } = openPage("/account?dialog=change-email");

  await screen.findByRole("heading", { name: "Akun saya" });

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
});
