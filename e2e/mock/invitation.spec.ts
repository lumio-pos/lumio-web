import type { Page } from "@playwright/test";
import { fail, held, noConnection, ok, session } from "./answers.ts";
import { expect, keptInBrowser, test } from "./test.ts";

const token =
  "3f9a1c5e7b2d40869e1a7c3b5d8f02a46c9e1b7d3a5f80c2e4b6d9a1c3e5f708";
const otherToken = "0123456789abcdef".repeat(4);
const invitation = `/accept-invitation#token=${token}`;
const password = "teh-manis-sore";

const refused = fail(400, "E-110013", { field: "token" });

const passwordHint = "Minimal 8 karakter.";
const tooShort = "Kata sandi terlalu pendek. Pakai minimal 8 karakter.";
const different = "Kata sandi belum sama. Tulis ulang yang sama persis.";
const offline =
  "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.";
const pageProblem = "Halaman ini bermasalah. Muat ulang, lalu coba lagi.";

function parts(page: Page) {
  return {
    heading: page.getByRole("heading", { level: 1 }),
    password: page.getByRole("textbox", { name: "Kata sandi", exact: true }),
    repeat: page.getByRole("textbox", { name: "Ulangi kata sandi" }),
    submit: page.getByRole("button", { name: "Terima undangan" }),
    sending: page.getByRole("button", { name: "Memuat" }),
    banner: page.getByRole("alert"),
    toSignIn: page.getByRole("link", { name: "Ke halaman masuk" }),
  };
}

/** Enter in the last field, so the focus stays in a field. */
async function accept(page: Page) {
  const { password: first, repeat } = parts(page);
  await first.fill(password);
  await repeat.fill(password);
  await page.keyboard.press("Enter");
}

async function expectSignIn(page: Page, notice: string) {
  // The exact address also proves that the token is gone from it.
  await expect(page).toHaveURL("/sign-in");
  await expect(page).toHaveTitle("Masuk · Lumio");
  await expect(page.getByRole("alert")).toHaveText(notice);
  const email = page.getByRole("textbox", { name: "Email" });
  await expect(email).toHaveValue("");
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(notice);
}

async function expectDeadLink(page: Page) {
  const { heading, toSignIn } = parts(page);
  await expect(heading).toHaveText("Undangan sudah tidak berlaku");
  await expect(heading).toBeFocused();
  await expect(page).toHaveTitle("Undangan sudah tidak berlaku · Lumio");
  await expect(
    page.getByText(
      "Undangan berlaku 7 hari dan hanya bisa dipakai sekali. Minta pemilik atau manajer mengirim undangan baru.",
    ),
  ).toBeVisible();
  await expect(toSignIn).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
}

test.describe("Terima undangan", () => {
  test("an invited person sees what to do", async ({ page, checkPage }) => {
    await page.goto(invitation);

    const { heading, password: first, repeat, submit } = parts(page);
    await expect(heading).toHaveText("Terima undangan");
    await expect(heading).toBeFocused();
    await expect(page).toHaveTitle("Terima undangan · Lumio");
    await expect(
      page.getByText(
        "Buat kata sandi untuk akun back office kamu. Setelah itu, masuk dengan email yang menerima undangan ini.",
      ),
    ).toBeVisible();
    await expect(first).toHaveAttribute("placeholder", "Buat kata sandi");
    await expect(first).toHaveAttribute("autocomplete", "new-password");
    await expect(first).toHaveAccessibleDescription(passwordHint);
    await expect(repeat).toHaveAttribute(
      "placeholder",
      "Tulis ulang kata sandi",
    );
    await expect(repeat).toHaveAttribute("autocomplete", "new-password");
    await expect(submit).toBeEnabled();
    await expect(page.getByText("Lumio", { exact: true })).toBeVisible();
    await expect(
      page.getByText(`© ${new Date().getFullYear()} Lumio`),
    ).toBeVisible();
    await expect(page.getByText("Bantu kelola usaha bersama")).toBeVisible();
    await expect(
      page.getByText(
        "Dengan akun back office, kamu bisa membuka laporan dan pengaturan sesuai peranmu.",
      ),
    ).toBeVisible();
    await checkPage();
  });

  test("the page fits on a phone, without the picture panel", async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(invitation);

    await expect(parts(page).submit).toBeVisible();
    await expect(page.getByText("Bantu kelola usaha bersama")).toBeHidden();
    await checkPage();
  });

  test("accepting leads to sign-in with the news that the account is ready", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto(invitation);
    await accept(page);

    await expectSignIn(page, "Akun siap. Silakan masuk.");
    expect(api.requests("acceptInvitation").map(({ body }) => body)).toEqual([
      { token, password },
    ]);
    await checkPage();
  });

  test("Back after accepting does not return to the used link", async ({
    page,
    api,
  }) => {
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto("/forgot-password");
    await expect(parts(page).heading).toBeVisible();
    await page.goto(invitation);
    await accept(page);
    await expectSignIn(page, "Akun siap. Silakan masuk.");

    await page.goBack();
    await expect(page).toHaveURL("/forgot-password");
    // A test that ends earlier lets this request past the mock.
    await expect.poll(() => api.requests("getSession")).toHaveLength(2);
  });

  for (const { title, answer } of [
    { title: "Undangan sudah tidak berlaku", answer: refused },
    { title: "Email ini sudah punya akun", answer: fail(409, "E-110014") },
  ]) {
    test(`Back after "${title}" does not return to the refused link`, async ({
      page,
      api,
    }) => {
      api.answer("acceptInvitation", [answer]);
      await page.goto("/forgot-password");
      const { heading, toSignIn } = parts(page);
      await expect(heading).toBeVisible();
      await page.goto(invitation);
      await accept(page);
      await expect(heading).toHaveText(title);
      await toSignIn.click();
      await expect(heading).toHaveText("Masuk ke Lumio");

      await page.goBack();
      await expect(page).toHaveURL("/forgot-password");
      // A test that ends earlier lets this request past the mock.
      await expect.poll(() => api.requests("getSession")).toHaveLength(3);
    });
  }

  test("the whole form works with the keyboard alone", async ({
    page,
    api,
    tab,
  }) => {
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto(invitation);
    const { heading, password: first, repeat, submit } = parts(page);
    await expect(heading).toBeFocused();

    await page.keyboard.press(tab);
    await expect(first).toBeFocused();
    await page.keyboard.type(password);
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("button", { name: "Tampilkan kata sandi", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("button", { name: "Sembunyikan kata sandi", exact: true }),
    ).toBeFocused();
    await page.keyboard.press(tab);
    await expect(repeat).toBeFocused();
    await page.keyboard.type(password);
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("button", { name: "Tampilkan kata sandi yang diulang" }),
    ).toBeFocused();
    await page.keyboard.press(tab);
    await expect(submit).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("acceptInvitation").map(({ body }) => body)).toEqual([
      { token, password },
    ]);
  });

  test("each eye shows only the password of its own field", async ({
    page,
  }) => {
    await page.goto(invitation);
    const { password: first, repeat } = parts(page);
    await first.fill(password);
    await repeat.fill(password);

    await page
      .getByRole("button", { name: "Tampilkan kata sandi", exact: true })
      .click();
    await expect(first).toHaveAttribute("type", "text");
    await expect(repeat).toHaveAttribute("type", "password");

    // Only the eye of the second field still offers to show something.
    await page.getByRole("button", { name: /^Tampilkan / }).click();
    await expect(repeat).toHaveAttribute("type", "text");
    await page
      .getByRole("button", { name: "Sembunyikan kata sandi", exact: true })
      .click();
    await expect(first).toHaveAttribute("type", "password");
    await expect(repeat).toHaveAttribute("type", "text");
  });

  test("while the answer is on its way the form waits and hides the password", async ({
    page,
    api,
    checkPage,
  }) => {
    const answer = held(ok(null));
    api.answer("acceptInvitation", [answer]);
    await page.goto(invitation);
    const { password: first, repeat, submit, sending } = parts(page);
    await first.fill(password);
    await repeat.fill(password);
    await page
      .getByRole("button", { name: "Tampilkan kata sandi", exact: true })
      .click();
    await expect(first).toHaveAttribute("type", "text");
    await submit.click();

    await expect(sending).toContainText("Terima undangan");
    await expect(sending).toBeDisabled();
    await expect(sending).toBeFocused();
    for (const field of [first, repeat]) {
      await expect(field).not.toBeEditable();
      await expect(field).toHaveValue(password);
      await expect(field).toHaveAttribute("type", "password");
    }
    const eyes = page.getByRole("button", { name: /^Tampilkan / });
    await expect(eyes).toHaveCount(2);
    await expect(eyes.first()).toBeDisabled();
    await expect(eyes.last()).toBeDisabled();
    await checkPage();

    // The one planned answer makes a second request fail the test.
    await page.keyboard.press("Enter");
    answer.release();
    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("acceptInvitation")).toHaveLength(1);
  });

  test("an empty form names both problems and sends nothing", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto(invitation);
    const { password: first, repeat, submit } = parts(page);
    await submit.click();

    await expect(first).toHaveAccessibleDescription(tooShort);
    await expect(first).toHaveAttribute("aria-invalid", "true");
    await expect(first).toBeFocused();
    await expect(repeat).toHaveAccessibleDescription(different);
    await expect(repeat).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText(tooShort)).toBeVisible();
    await expect(page.getByText(different)).toBeVisible();
    await expect(page.getByText(passwordHint, { exact: true })).toBeHidden();
    expect(api.requests("acceptInvitation")).toEqual([]);
    await checkPage();
  });

  test("mistakes are named after a press on the button, then on every change", async ({
    page,
    api,
  }) => {
    await page.goto(invitation);
    const { password: first, repeat, submit } = parts(page);
    // Seven characters for a person, fourteen for a string length.
    await first.fill("🍵".repeat(7));
    await repeat.fill("🍵");
    await submit.focus();
    await expect(first).toHaveAccessibleDescription(passwordHint);
    await expect(repeat).toHaveAccessibleDescription("");

    await submit.click();
    await expect(first).toHaveAccessibleDescription(tooShort);
    await expect(repeat).toHaveAccessibleDescription(different);

    await first.fill("🍵".repeat(8));
    await expect(first).toHaveAccessibleDescription(passwordHint);
    await expect(first).not.toHaveAttribute("aria-invalid", "true");
    await expect(repeat).toHaveAccessibleDescription(different);
    await repeat.fill("🍵".repeat(8));
    await expect(repeat).toHaveAccessibleDescription("");
    await expect(repeat).not.toHaveAttribute("aria-invalid", "true");
    expect(api.requests("acceptInvitation")).toEqual([]);
  });

  test("two different passwords are caught before anything is sent", async ({
    page,
    api,
  }) => {
    await page.goto(invitation);
    const { password: first, repeat } = parts(page);
    await first.fill(password);
    await repeat.fill(`${password} `);
    await first.press("Enter");

    await expect(repeat).toHaveAccessibleDescription(different);
    await expect(repeat).toBeFocused();
    await expect(first).toHaveAccessibleDescription(passwordHint);
    await expect(first).toHaveValue(password);
    expect(api.requests("acceptInvitation")).toEqual([]);

    // The typing mistake can also be in the first field.
    await first.fill(`${password} `);
    await expect(repeat).toHaveAccessibleDescription("");
  });

  test("a password over 128 characters is refused, not cut", async ({
    page,
    api,
  }) => {
    const long = "a".repeat(129);
    await page.goto(invitation);
    const { password: first, repeat } = parts(page);
    await first.fill(long);
    await repeat.fill(long);
    await repeat.press("Enter");

    await expect(first).toHaveAccessibleDescription(
      "Kata sandi terlalu panjang. Pakai maksimal 128 karakter.",
    );
    await expect(first).toBeFocused();
    await expect(first).toHaveValue(long);
    expect(api.requests("acceptInvitation")).toEqual([]);
  });

  test("a password that Lumio refuses can be replaced with the same link", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("acceptInvitation", [
      fail(400, "E-110002", { field: "password" }),
      ok(null),
    ]);
    await page.goto(invitation);
    await accept(page);

    const { password: first, repeat, banner } = parts(page);
    await expect(first).toHaveAccessibleDescription(
      "Kata sandi harus 8 sampai 128 karakter.",
    );
    await expect(first).toHaveAttribute("aria-invalid", "true");
    await expect(first).toBeFocused();
    await expect(banner).toHaveCount(0);
    await checkPage();

    await first.fill("kopi-tubruk-pagi");
    await repeat.fill("kopi-tubruk-pagi");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("acceptInvitation").map(({ body }) => body)).toEqual([
      { token, password },
      { token, password: "kopi-tubruk-pagi" },
    ]);
  });

  for (const { when, answer, text } of [
    { when: "the internet is gone", answer: noConnection, text: offline },
    {
      when: "Lumio refuses with a code this page does not know",
      answer: fail(413, "E-100006"),
      text: pageProblem,
    },
  ]) {
    test(`everything typed stays when ${when}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("acceptInvitation", [answer]);
      await page.goto(invitation);
      await accept(page);

      const { password: first, repeat, submit, banner } = parts(page);
      await expect(banner).toHaveText(text);
      await expect(first).toHaveValue(password);
      await expect(repeat).toHaveValue(password);
      await expect(repeat).toBeEditable();
      await expect(repeat).toBeFocused();
      await expect(submit).toBeEnabled();
      await checkPage();
    });
  }

  test("after too many tries the message stays until the wait is over", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("acceptInvitation", [
      fail(429, "E-100007", { retryAfterSeconds: 90 }),
    ]);
    await page.clock.install();
    await page.goto(invitation);
    await accept(page);

    const { password: first, submit, banner } = parts(page);
    await expect(banner).toHaveText("Terlalu sering. Coba lagi dalam 2 menit.");
    await expect(submit).toBeEnabled();
    await checkPage();

    await page.clock.fastForward("01:00");
    await expect(banner).toBeVisible();
    await page.clock.fastForward("00:31");
    await expect(banner).toHaveCount(0);
    await expect(first).toHaveValue(password);
  });

  test("each new try clears the message and can still succeed", async ({
    page,
    api,
  }) => {
    const second = held(fail(429, "E-110009"));
    api.answer("acceptInvitation", [fail(429, "E-110009"), second, ok(null)]);
    await page.goto(invitation);
    await accept(page);
    const { submit, sending, banner } = parts(page);
    await expect(banner).toBeVisible();

    await submit.click();
    await expect(sending).toBeVisible();
    await expect(banner).toHaveCount(0);
    second.release();
    await expect(banner).toHaveText("Server sedang sibuk. Coba lagi sebentar.");

    await submit.click();
    await expectSignIn(page, "Akun siap. Silakan masuk.");
  });

  test("waiting ends after 30 seconds, and a used link then means the account may exist", async ({
    page,
    api,
  }) => {
    api.answer("acceptInvitation", [held(ok(null)), refused]);
    await page.clock.install();
    await page.goto(invitation);
    await accept(page);
    const { submit, sending, banner } = parts(page);
    await expect(sending).toBeVisible();
    await page.clock.fastForward("00:30");
    await expect(banner).toHaveText(offline);
    await submit.click();

    await expectSignIn(page, "Akun kamu mungkin sudah jadi. Coba masuk dulu.");
  });

  test("a reload keeps the invitation usable", async ({ page, api }) => {
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto(invitation);
    const { password: first, submit } = parts(page);
    await first.fill(password);
    await page.reload();

    await expect(submit).toBeVisible();
    await expect(first).toHaveValue("");
    await accept(page);
    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("acceptInvitation").map(({ body }) => body)).toEqual([
      { token, password },
    ]);
  });

  test("a second link in the same tab starts with an empty form", async ({
    page,
    api,
  }) => {
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto(invitation);
    const { password: first, repeat } = parts(page);
    await first.fill("pendek");
    await first.press("Enter");
    await expect(first).toHaveAccessibleDescription(tooShort);

    await page.goto(`/accept-invitation#token=${otherToken}`);
    await expect(first).toHaveValue("");
    await expect(first).toHaveAccessibleDescription(passwordHint);
    await expect(repeat).toHaveAccessibleDescription("");
    await accept(page);
    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("acceptInvitation").map(({ body }) => body)).toEqual([
      { token: otherToken, password },
    ]);
  });

  test("the token stays out of storage, history state and title", async ({
    page,
    api,
  }) => {
    const expectNoToken = async () => {
      const kept = await keptInBrowser(page);
      expect(kept).not.toContain(token);
      expect(kept).not.toContain(otherToken);
    };
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto(invitation);
    const { password: first, heading } = parts(page);
    await first.fill(password);
    await page.goto(`/accept-invitation#token=${otherToken}`);
    await expect(first).toHaveValue("");

    // A page load, because the router saves its storage when the page is left.
    await page.goto("/forgot-password");
    await expect(heading).toBeVisible();
    await expectNoToken();

    await page.goto(invitation);
    await accept(page);
    await expectSignIn(page, "Akun siap. Silakan masuk.");
    await expectNoToken();
    await page.reload();
    await expect(heading).toHaveText("Masuk ke Lumio");
    await expectNoToken();
  });

  test("a colleague who is signed in on this browser does not get in the way", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("getSession", ok(session()));
    api.answer("acceptInvitation", [ok(null)]);
    await page.goto(invitation);
    await expect(parts(page).heading).toHaveText("Terima undangan");
    await checkPage();
    await expect(page).toHaveURL(invitation);
    await accept(page);

    await expectSignIn(page, "Akun siap. Silakan masuk.");
    await checkPage();
    // Without the notice the sign-in page would open the app of the colleague.
    await expect(page).toHaveURL("/sign-in");
    const [sent] = api.requests("acceptInvitation");
    expect(sent?.headers).not.toHaveProperty("x-csrf-token");
  });

  test("a colleague who is signed in stays out of the way after a forgotten password", async ({
    page,
    api,
  }) => {
    api.answer("getSession", ok(session()));
    api.answer("acceptInvitation", [ok(null)]);
    api.answer("requestPasswordReset", [ok(null)]);
    await page.goto(invitation);
    await accept(page);
    await expectSignIn(page, "Akun siap. Silakan masuk.");

    await page.getByRole("link", { name: "Lupa kata sandi?" }).click();
    const { heading } = parts(page);
    await expect(heading).toHaveText("Lupa kata sandi?");
    await page
      .getByRole("textbox", { name: "Email" })
      .fill("sari@kopi.example");
    await page.keyboard.press("Enter");
    await expect(heading).toHaveText("Cek email kamu");
    await page.getByRole("link", { name: "Kembali ke halaman masuk" }).click();

    await expect(heading).toHaveText("Masuk ke Lumio");
    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("getSession")).toEqual([]);
  });
});

test.describe("Undangan sudah tidak berlaku", () => {
  test("a link that was cut off is refused at once", async ({ page, api }) => {
    await page.goto(invitation.slice(0, -1));

    await expectDeadLink(page);
    expect(api.requests("acceptInvitation")).toEqual([]);
  });

  test("a used or old link is refused after the password, and sign-in is one press away", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("acceptInvitation", [refused]);
    await page.goto(invitation);
    await accept(page);

    await expectDeadLink(page);
    await checkPage();

    await parts(page).toSignIn.click();
    await expect(page).toHaveURL("/sign-in");
    await expect(
      page.getByRole("heading", { name: "Masuk ke Lumio" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("a lost answer of another link does not count for this one", async ({
    page,
    api,
  }) => {
    api.answer("acceptInvitation", [noConnection, refused]);
    await page.goto(invitation);
    await accept(page);
    const { password: first, banner } = parts(page);
    await expect(banner).toHaveText(offline);

    await page.goto(`/accept-invitation#token=${otherToken}`);
    await expect(first).toHaveValue("");
    await expect(banner).toHaveCount(0);
    await accept(page);
    await expectDeadLink(page);
  });

  test("the page follows a good link and then a broken one in the same tab", async ({
    page,
  }) => {
    await page.goto("/accept-invitation");
    await expectDeadLink(page);

    await page.goto(invitation);
    const { heading, password: first } = parts(page);
    await expect(heading).toHaveText("Terima undangan");
    await expect(heading).toBeFocused();
    await expect(page).toHaveTitle("Terima undangan · Lumio");
    await expect(first).toBeVisible();

    await page.goto("/accept-invitation#token=abc");
    await expectDeadLink(page);
  });
});

test.describe("Email ini sudah punya akun", () => {
  test("the person learns why and reaches sign-in with the keyboard", async ({
    page,
    api,
    tab,
    checkPage,
  }) => {
    api.answer("acceptInvitation", [fail(409, "E-110014")]);
    await page.goto(invitation);
    await accept(page);

    const { heading, toSignIn } = parts(page);
    await expect(heading).toHaveText("Email ini sudah punya akun");
    await expect(heading).toBeFocused();
    await expect(page).toHaveTitle("Email ini sudah punya akun · Lumio");
    await expect(
      page.getByText(
        "Satu akun hanya untuk satu usaha. Minta pemilik atau manajer mengundang email lain.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("button")).toHaveCount(0);
    await checkPage();

    await page.keyboard.press(tab);
    await expect(toSignIn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/sign-in");
    await expect(heading).toHaveText("Masuk ke Lumio");
    await expect(page.getByRole("alert")).toHaveCount(0);
    // A test that ends earlier lets this request past the mock.
    await expect.poll(() => api.requests("getSession")).toHaveLength(1);
  });
});
