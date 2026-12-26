import type { Page, Route } from "@playwright/test";
import { session } from "../../src/testing/session.ts";
import { fail, held, noConnection, ok, proxyPage } from "./answers.ts";
import { expect, expectSignedIn, keptInBrowser, test } from "./test.ts";

const rina = {
  businessName: "Kopi Senja",
  email: "rina@kopisenja.example",
  password: "kopi-tubruk-pagi",
};
const start = Date.parse("2026-12-23T10:00:00+07:00");
const second = 1000;
const minute = 60 * second;

const texts = {
  shortPassword: "Kata sandi terlalu pendek. Pakai minimal 8 karakter.",
  malformedEmail: "Tulis email lengkap, misalnya nama@gmail.com.",
  noConnection:
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  outage: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  brokenPage: "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
  refusedCode: "Kode salah atau sudah tidak berlaku.",
  newCode: "Cek email kamu. Pakai kode dari email terbaru.",
};

const wrongCode = fail(400, "E-110004", { field: "code" });

const businessNameField = (page: Page) =>
  page.getByRole("textbox", { name: "Nama usaha" });
const emailField = (page: Page) => page.getByRole("textbox", { name: "Email" });
const passwordField = (page: Page) =>
  page.getByRole("textbox", { name: "Kata sandi" });
const sendCode = (page: Page) =>
  page.getByRole("button", { name: "Kirim kode" });

const codeField = (page: Page) => page.getByRole("textbox", { name: /kode/i });
const createAccount = (page: Page) =>
  page.getByRole("button", { name: "Buat akun" });
const askAgain = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const changeEmail = (page: Page) =>
  page.getByRole("link", { name: "Ganti email" });

const pendingButton = (page: Page) =>
  page.getByRole("button", { name: "Memuat" });
const message = (page: Page) => page.getByRole("alert");
const signUpHeading = (page: Page) =>
  page.getByRole("heading", { name: "Daftarkan usahamu", exact: true });

async function fillIn(page: Page, account = rina) {
  await businessNameField(page).fill(account.businessName);
  await emailField(page).fill(account.email);
  await passwordField(page).fill(account.password);
}

async function expectFields(page: Page, account: typeof rina) {
  await expect(businessNameField(page)).toHaveValue(account.businessName);
  await expect(emailField(page)).toHaveValue(account.email);
  await expect(passwordField(page)).toHaveValue(account.password);
}

/** The test has to answer `startRegistration`. */
async function openCodePage(page: Page, account = rina) {
  await page.goto("/sign-up");
  await fillIn(page, account);
  await sendCode(page).click();
  await expect(codeField(page)).toBeFocused();
}

/** The code page has to be open, with the focus in the code. */
async function sendDigits(page: Page) {
  await page.keyboard.type("482190");
  await createAccount(page).click();
}

test.describe("Sign-up page", () => {
  test("shows an empty form and what Lumio offers", async ({
    page,
    checkPage,
  }) => {
    await page.goto("/sign-up");

    await expect(page).toHaveTitle("Daftar · Lumio");
    await expect(signUpHeading(page)).toBeFocused();
    await expect(
      page.getByText(
        "Coba gratis 30 hari. Isi data usahamu, lalu kami kirim kode ke email kamu.",
      ),
    ).toBeVisible();
    await expectFields(page, { businessName: "", email: "", password: "" });
    await expect(businessNameField(page)).toHaveAttribute(
      "placeholder",
      "Contoh: Kopi Senja",
    );
    await expect(emailField(page)).toHaveAttribute(
      "placeholder",
      "nama@usahamu.com",
    );
    await expect(passwordField(page)).toHaveAttribute(
      "placeholder",
      "Buat kata sandi",
    );
    await expect(passwordField(page)).toHaveAccessibleDescription(
      "Minimal 8 karakter.",
    );
    await expect(sendCode(page)).toBeEnabled();
    await expect(page.getByText("Sudah punya akun?")).toBeVisible();
    await expect(page.getByText("Coba Lumio gratis 30 hari")).toBeVisible();
    await expect(
      page.getByText(
        "Daftarkan usahamu, tambah outlet, lalu ajak staf mulai berjualan.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(`© ${new Date().getFullYear()} Lumio`),
    ).toBeVisible();
    await expect(message(page)).toHaveCount(0);
    await checkPage();
  });

  test("tells a password manager what each field is for", async ({ page }) => {
    await page.goto("/sign-up");

    await expect(businessNameField(page)).toHaveAttribute(
      "autocomplete",
      "organization",
    );
    await expect(emailField(page)).toHaveAttribute("autocomplete", "username");
    await expect(passwordField(page)).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
  });

  test("works with the keyboard only", async ({ page, api, tab }) => {
    api.answer("startRegistration", ok(null));
    await page.goto("/sign-up");
    await expect(signUpHeading(page)).toBeFocused();

    await page.keyboard.press(tab);
    await expect(businessNameField(page)).toBeFocused();
    await page.keyboard.type(rina.businessName);
    await page.keyboard.press(tab);
    await expect(emailField(page)).toBeFocused();
    await page.keyboard.type(rina.email);
    await page.keyboard.press(tab);
    await expect(passwordField(page)).toBeFocused();
    await page.keyboard.type(rina.password);

    await page.keyboard.press(tab);
    await expect(
      page.getByRole("button", { name: "Tampilkan kata sandi" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Sembunyikan kata sandi" }),
    ).toBeFocused();
    await expect(passwordField(page)).toHaveAttribute("type", "text");

    await page.keyboard.press(tab);
    await expect(sendCode(page)).toBeFocused();
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("link", { name: "Masuk", exact: true }),
    ).toBeFocused();
    await page.keyboard.press(`Shift+${tab}`);
    await page.keyboard.press("Enter");
    await expect(codeField(page)).toBeFocused();
  });

  test("leads to sign-in and forgets what was typed", async ({ page }) => {
    await page.goto("/sign-up");
    await fillIn(page);
    await page.getByRole("link", { name: "Masuk", exact: true }).click();

    await expect(page).toHaveTitle("Masuk · Lumio");
    await expect(emailField(page)).toHaveValue("");
    await expect(message(page)).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveTitle("Daftar · Lumio");
    await expectFields(page, { businessName: "", email: "", password: "" });
  });

  test("goes straight to the app for a person who is signed in", async ({
    page,
    api,
  }) => {
    await page.goto("/sign-in");
    await expect(page).toHaveTitle("Masuk · Lumio");
    api.answer("getSession", ok(session()));
    await page.goto("/sign-up");
    await expectSignedIn(page);

    // The sign-up page is not in the history, so Back skips it.
    api.answer("getSession", fail(401, "E-110006"));
    await page.goBack();
    await expect(page).toHaveTitle("Masuk · Lumio");
  });

  test("names every empty field and starts at the first one", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto("/sign-up");
    await sendCode(page).click();

    await expect(businessNameField(page)).toHaveAccessibleDescription(
      "Tulis nama usaha kamu.",
    );
    await expect(emailField(page)).toHaveAccessibleDescription(
      "Tulis email kamu.",
    );
    await expect(passwordField(page)).toHaveAccessibleDescription(
      texts.shortPassword,
    );
    await expect(businessNameField(page)).toBeFocused();
    expect(api.requests("startRegistration")).toEqual([]);
    await checkPage();
  });

  test("complains about an unfinished email after Kirim kode, until it is right", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto("/sign-up");
    await fillIn(page, { ...rina, email: "rina@kopisenja" });
    await expect(passwordField(page)).toBeFocused();
    await expect(emailField(page)).not.toHaveAttribute("aria-invalid", "true");

    await sendCode(page).click();
    await expect(page.getByText(texts.malformedEmail)).toBeVisible();
    await expect(emailField(page)).toBeFocused();
    await expect(emailField(page)).toHaveAttribute("aria-invalid", "true");
    await expect(emailField(page)).toHaveAccessibleDescription(
      texts.malformedEmail,
    );
    await expect(passwordField(page)).toHaveAccessibleDescription(
      "Minimal 8 karakter.",
    );
    await expect(sendCode(page)).toBeEnabled();
    expect(api.requests("startRegistration")).toEqual([]);
    await checkPage();

    await emailField(page).press("End");
    await page.keyboard.type(".example");
    await expect(page.getByText(texts.malformedEmail)).toBeHidden();
    await expect(emailField(page)).not.toHaveAttribute("aria-invalid", "true");
  });

  for (const { what, typed, field, text } of [
    {
      what: "a business name of blanks",
      typed: { businessName: "   " },
      field: businessNameField,
      text: "Tulis nama usaha kamu.",
    },
    {
      what: "a business name over 100 characters",
      typed: { businessName: "a".repeat(101) },
      field: businessNameField,
      text: "Nama usaha terlalu panjang. Pakai maksimal 100 karakter.",
    },
    {
      what: "an email over 254 characters",
      typed: { email: `${"a".repeat(242)}@kopi.example` },
      field: emailField,
      text: texts.malformedEmail,
    },
    {
      what: "a password under 8 characters",
      typed: { password: "kopi123" },
      field: passwordField,
      text: texts.shortPassword,
    },
    {
      what: "a password over 128 characters",
      typed: { password: "a".repeat(129) },
      field: passwordField,
      text: "Kata sandi terlalu panjang. Pakai maksimal 128 karakter.",
    },
  ]) {
    test(`does not accept ${what}`, async ({ page, api }) => {
      await page.goto("/sign-up");
      await fillIn(page, { ...rina, ...typed });
      await sendCode(page).click();

      await expect(field(page)).toHaveAccessibleDescription(text);
      await expect(field(page)).toBeFocused();
      expect(api.requests("startRegistration")).toEqual([]);
    });
  }

  test("accepts the longest name and password, an emoji counting as one", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", ok(null));
    await openCodePage(page, {
      ...rina,
      businessName: "🍜".repeat(100),
      password: "🍜".repeat(128),
    });
  });

  test("shows that the code is being sent and takes no second press", async ({
    page,
    api,
    checkPage,
  }) => {
    const answer = held(ok(null));
    api.answer("startRegistration", [answer]);
    await page.goto("/sign-up");
    await fillIn(page);
    await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
    await passwordField(page).press("Enter");

    await expect(pendingButton(page)).toContainText("Kirim kode");
    await expectFields(page, rina);
    await expect(businessNameField(page)).not.toBeEditable();
    await expect(emailField(page)).not.toBeEditable();
    await expect(passwordField(page)).not.toBeEditable();
    await expect(passwordField(page)).toHaveAttribute("type", "password");
    await expect(passwordField(page)).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Tampilkan kata sandi" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("link", { name: "Masuk", exact: true }),
    ).toBeDisabled();
    await checkPage();

    await page.keyboard.press("Enter");
    answer.release();
    await expect(codeField(page)).toBeFocused();
    expect(api.requests("startRegistration").map(({ body }) => body)).toEqual([
      { email: rina.email, turnstileToken: "token-1" },
    ]);
  });

  for (const { what, keepAway } of [
    { what: "was blocked", keepAway: (route: Route) => route.abort() },
    // The next script must not get this request, which still hangs.
    { what: "never came", keepAway: () => {} },
  ]) {
    test(`loads the challenge again when its script ${what}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("startRegistration", ok(null));
      // Only the first script, and never unrouted: Playwright would then send a
      // request that still hangs on to Cloudflare, whose script could come
      // before the next one.
      await page.route(
        ({ host, searchParams }) =>
          host === "challenges.cloudflare.com" && !searchParams.has("retry"),
        keepAway,
      );
      await page.clock.install();
      // The script that never comes keeps the page from counting as loaded.
      await page.goto("/sign-up", { waitUntil: "domcontentloaded" });
      await expect(signUpHeading(page)).toBeVisible();
      await page.clock.fastForward(30 * second);
      await expect(message(page)).toContainText(
        "Verifikasi keamanan tidak bisa dimuat. Cek internetmu atau matikan pemblokir iklan, lalu coba lagi.",
      );
      // The browser logs the script that was blocked.
      await checkPage({ isBroken: true });

      await page.getByRole("button", { name: "Coba lagi" }).click();
      await expect(message(page)).toHaveCount(0);
      await expect(signUpHeading(page)).toBeFocused();
      await fillIn(page);
      await sendCode(page).click();
      await expect(codeField(page)).toBeFocused();
    });
  }

  test("says how long to wait after too many requests", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer(
      "startRegistration",
      fail(429, "E-100007", { retryAfterSeconds: 700 }),
    );
    await page.clock.install();
    await page.goto("/sign-up");
    await fillIn(page);
    await sendCode(page).click();

    await expect(message(page)).toHaveText(
      "Terlalu sering. Coba lagi dalam 12 menit.",
    );
    await expectFields(page, rina);
    await expect(sendCode(page)).toBeEnabled();
    await expect(sendCode(page)).toBeFocused();
    await checkPage();

    await page.clock.fastForward(700 * second);
    await expect(message(page)).toHaveCount(0);
    await expectFields(page, rina);
  });

  for (const { what, answer, text } of [
    {
      what: "there is no connection",
      answer: noConnection,
      text: texts.noConnection,
    },
    {
      what: "a page that is not from Lumio answers",
      answer: proxyPage,
      text: texts.outage,
    },
    {
      what: "the database is away",
      answer: fail(503, "E-100004"),
      text: texts.outage,
    },
    {
      what: "the request counts as coming from another site",
      answer: fail(403, "E-110007"),
      text: texts.brokenPage,
    },
    {
      what: "the request does not match the contract",
      answer: fail(400, "E-100005"),
      text: texts.brokenPage,
    },
    {
      what: "the request is too large",
      answer: fail(413, "E-100006"),
      text: texts.brokenPage,
    },
  ]) {
    test(`keeps everything typed when ${what}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("startRegistration", answer);
      await page.goto("/sign-up");
      await fillIn(page);
      await emailField(page).press("Enter");

      await expect(message(page)).toHaveText(text);
      await expect(emailField(page)).toBeFocused();
      await expectFields(page, rina);
      await checkPage();
    });
  }

  test("gives up after 30 seconds without an answer", async ({ page, api }) => {
    api.answer("startRegistration", held(ok(null)));
    await page.clock.install();
    await page.goto("/sign-up");
    await fillIn(page);
    await sendCode(page).click();
    await expect.poll(() => api.requests("startRegistration")).toHaveLength(1);

    await page.clock.fastForward(30 * second);
    await expect(message(page)).toHaveText(texts.noConnection);
    await expect(pendingButton(page)).toHaveCount(0);
  });

  test("takes the message away during the next try", async ({ page, api }) => {
    const answer = held(ok(null));
    api.answer("startRegistration", [noConnection, answer]);
    await page.goto("/sign-up");
    await fillIn(page);
    await sendCode(page).click();
    await expect(message(page)).toBeVisible();

    await sendCode(page).click();
    await expect(pendingButton(page)).toBeVisible();
    await expect(message(page)).toHaveCount(0);
    answer.release();
    await expect(codeField(page)).toBeFocused();
  });

  test("shows on the field that Lumio cannot use the email", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("startRegistration", fail(400, "E-110001", { field: "email" }));
    await page.goto("/sign-up");
    await fillIn(page);
    await sendCode(page).click();

    await expect(emailField(page)).toHaveAccessibleDescription(
      texts.malformedEmail,
    );
    await expect(emailField(page)).toBeFocused();
    await expect(message(page)).toHaveCount(0);
    await expectFields(page, rina);
    await checkPage();
  });

  test("fits on a phone, with a long email address", async ({
    page,
    api,
    checkPage,
  }) => {
    const email = `${"rina.wijaya.".repeat(5)}rina@kopisenja.example`;
    api.answer("startRegistration", ok(null));
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/sign-up");
    await expect(signUpHeading(page)).toBeVisible();
    await expect(page.getByText("Coba Lumio gratis 30 hari")).toBeHidden();
    await checkPage();

    await fillIn(page, { ...rina, email });
    await sendCode(page).click();
    await expect(page.getByText(email)).toBeVisible();
    await checkPage();
  });
});

test.describe("Code page", () => {
  test("asks for the code and counts down to the next one", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("startRegistration", [ok(null)]);
    await page.clock.setFixedTime(start);
    await openCodePage(page);

    await expect(page).toHaveURL("/sign-up/verify");
    await expect(page).toHaveTitle("Masukkan kode · Lumio");
    await expect(
      page.getByRole("heading", { name: "Cek email kamu" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        `Kami kirim kode 6 angka ke ${rina.email}. Belum masuk? Cek folder spam, dan pakai kode dari email terbaru.`,
      ),
    ).toBeVisible();
    await expect(codeField(page)).toHaveValue("");
    await expect(createAccount(page)).toBeDisabled();
    await expect(page.getByText("Tidak dapat kode?")).toBeVisible();
    await expect(askAgain(page, "Kirim ulang (2:00)")).toBeDisabled();
    await expect(
      page.getByText("Kode bisa diminta paling banyak 3 kali dalam 1 jam."),
    ).toBeVisible();
    await expect(changeEmail(page)).toBeEnabled();
    await expect(message(page)).toHaveCount(0);

    await page.clock.setFixedTime(start + 18 * second);
    await expect(askAgain(page, "Kirim ulang (1:42)")).toBeDisabled();
    await page.keyboard.type("482");
    await expect(codeField(page)).toHaveValue("482");
    await expect(createAccount(page)).toBeDisabled();
    await checkPage();
  });

  test("creates the account and opens the app", async ({
    page,
    api,
    checkPage,
  }) => {
    const confirmed = held(ok(null));
    const signedIn = held(ok(session({ email: rina.email })));
    api.answer("startRegistration", [ok(null)]);
    api.answer("confirmRegistration", [confirmed]);
    api.answer("createSession", [signedIn]);
    await openCodePage(page, {
      businessName: `  ${rina.businessName} `,
      email: ` ${rina.email} `,
      password: ` ${rina.password} `,
    });
    await codeField(page).pressSequentially("482190");
    await createAccount(page).click();

    await expect(pendingButton(page)).toContainText("Buat akun");
    await expect(codeField(page)).toHaveValue("482190");
    await expect(codeField(page)).not.toBeEditable();
    await expect(
      page.getByRole("button", { name: /^Kirim ulang \(\d:\d\d\)$/ }),
    ).toBeDisabled();
    await expect(changeEmail(page)).toBeDisabled();
    await checkPage();

    confirmed.release();
    await expect.poll(() => api.requests("createSession")).toHaveLength(1);
    await expect(pendingButton(page)).toContainText("Buat akun");
    api.answer("getSession", ok(session({ email: rina.email })));
    signedIn.release();
    await expectSignedIn(page);
    await expect(page).toHaveURL("/");

    // The password goes out as typed, the name and the email without blanks.
    const { businessName, email } = rina;
    const password = ` ${rina.password} `;
    expect(api.requests("startRegistration").map(({ body }) => body)).toEqual([
      { email, turnstileToken: "token-1" },
    ]);
    expect(api.requests("confirmRegistration").map(({ body }) => body)).toEqual(
      [{ email, code: "482190", password, businessName }],
    );
    expect(api.requests("createSession").map(({ body }) => body)).toEqual([
      { email, password },
    ]);
  });

  test("works with the keyboard only and waits for all six digits", async ({
    page,
    api,
    tab,
  }) => {
    api.answer("startRegistration", ok(null));
    api.answer("confirmRegistration", [ok(null)]);
    api.answer("createSession", [ok(session())]);
    await openCodePage(page);

    await page.keyboard.type("48219");
    await page.keyboard.press("Enter");
    await page.keyboard.type("0");
    await expect(createAccount(page)).toBeEnabled();
    expect(api.requests("confirmRegistration")).toEqual([]);

    await page.keyboard.press(tab);
    await expect(createAccount(page)).toBeFocused();
    await page.keyboard.press(tab);
    await expect(changeEmail(page)).toBeFocused();
    await page.keyboard.press(`Shift+${tab}`);
    await page.keyboard.press(`Shift+${tab}`);
    await expect(codeField(page)).toBeFocused();
    api.answer("getSession", ok(session()));
    await page.keyboard.press("Enter");
    await expectSignedIn(page);
  });

  test("takes only digits while typing and stops at six", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", ok(null));
    await openCodePage(page);

    await page.keyboard.type("4a8-2 19");
    await expect(codeField(page)).toHaveValue("48219");
    await page.keyboard.press("Backspace");
    await expect(codeField(page)).toHaveValue("4821");
    await page.keyboard.type("9077");
    await expect(codeField(page)).toHaveValue("482190");
    await expect(createAccount(page)).toBeEnabled();
  });

  test("finds the six digits in a pasted text", async ({ page, api }) => {
    api.answer("startRegistration", ok(null));
    await page.goto("/sign-up");
    // Copied from a field, because only Chromium lets a test write to the
    // clipboard.
    await fillIn(page, { ...rina, businessName: "Kode: 482-190 77" });
    await businessNameField(page).press("ControlOrMeta+A");
    await page.keyboard.press("ControlOrMeta+C");
    await sendCode(page).click();

    await expect(codeField(page)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+V");
    await expect(codeField(page)).toHaveValue("482190");
    await expect(createAccount(page)).toBeEnabled();
  });

  test("offers the code of an email to the phone keyboard", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", ok(null));
    await openCodePage(page);

    await expect(codeField(page)).toHaveAttribute(
      "autocomplete",
      "one-time-code",
    );
    await expect(codeField(page)).toHaveAttribute("inputmode", "numeric");
  });

  test.describe("with a refused code", () => {
    test("shows it on all digits, and the next digit starts a new code", async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("startRegistration", ok(null));
      api.answer("confirmRegistration", [wrongCode]);
      await page.clock.setFixedTime(start);
      await openCodePage(page);
      await page.keyboard.type("482190");
      await page.clock.setFixedTime(start + 18 * second);
      await createAccount(page).click();

      await expect(message(page)).toHaveText(texts.refusedCode);
      await expect(codeField(page)).toHaveValue("482190");
      await expect(codeField(page)).toHaveAttribute("aria-invalid", "true");
      await expect(codeField(page)).toBeFocused();
      await expect(createAccount(page)).toBeEnabled();
      await expect(askAgain(page, "Kirim kode baru (1:42)")).toBeDisabled();
      await checkPage();

      await page.keyboard.type("7");
      await expect(codeField(page)).toHaveValue("7");
      await expect(codeField(page)).not.toHaveAttribute("aria-invalid", "true");
      await expect(message(page)).toHaveCount(0);
      await expect(createAccount(page)).toBeDisabled();
    });

    test("does not send the same digits again", async ({ page, api }) => {
      api.answer("startRegistration", ok(null));
      api.answer("confirmRegistration", [wrongCode]);
      await openCodePage(page);
      await sendDigits(page);
      await expect(message(page)).toHaveText(texts.refusedCode);

      await createAccount(page).click();
      await expect(codeField(page)).toBeFocused();
      await expect(codeField(page)).toHaveValue("482190");
      expect(api.requests("confirmRegistration")).toHaveLength(1);
    });

    test("gets a new code once the wait is over", async ({ page, api }) => {
      api.answer("startRegistration", [ok(null), ok(null)]);
      api.answer("confirmRegistration", [wrongCode, ok(null)]);
      api.answer("createSession", [ok(session())]);
      await page.clock.setFixedTime(start);
      await openCodePage(page);
      await sendDigits(page);
      await expect(message(page)).toHaveText(texts.refusedCode);

      await page.clock.setFixedTime(start + 2 * minute);
      await askAgain(page, "Kirim kode baru").click();
      await expect(message(page)).toHaveText(texts.newCode);
      await expect(codeField(page)).toHaveValue("");
      await expect(codeField(page)).not.toHaveAttribute("aria-invalid", "true");
      await expect(codeField(page)).toBeFocused();
      await expect(askAgain(page, "Kirim ulang (2:00)")).toBeDisabled();

      await page.keyboard.type("731046");
      api.answer("getSession", ok(session()));
      await createAccount(page).click();
      await expectSignedIn(page);
    });
  });

  test.describe("asking again", () => {
    test("sends another code after 2 minutes and starts over", async ({
      page,
      api,
      checkPage,
    }) => {
      const again = held(ok(null));
      api.answer("startRegistration", [ok(null), again]);
      await page.clock.setFixedTime(start);
      await openCodePage(page);
      await page.keyboard.type("482");
      await page.clock.setFixedTime(start + 2 * minute - second);
      await expect(askAgain(page, "Kirim ulang (0:01)")).toBeDisabled();
      await page.clock.setFixedTime(start + 2 * minute);
      await askAgain(page, "Kirim ulang").click();

      await expect(codeField(page)).not.toBeEditable();
      await expect(changeEmail(page)).toBeDisabled();
      again.release();
      await expect(message(page)).toHaveText(texts.newCode);
      await expect(codeField(page)).toHaveValue("");
      await expect(codeField(page)).toBeEditable();
      await expect(codeField(page)).toBeFocused();
      await expect(askAgain(page, "Kirim ulang (2:00)")).toBeDisabled();
      expect(api.requests("startRegistration").map(({ body }) => body)).toEqual(
        [
          { email: rina.email, turnstileToken: "token-1" },
          { email: rina.email, turnstileToken: "token-2" },
        ],
      );
      await checkPage();
    });

    test("waits for the rest of the hour after three codes", async ({
      page,
      api,
    }) => {
      api.answer("startRegistration", [ok(null), ok(null), ok(null)]);
      await page.clock.setFixedTime(start);
      await openCodePage(page);
      await page.clock.setFixedTime(start + 2 * minute);
      await askAgain(page, "Kirim ulang").click();
      await expect(askAgain(page, "Kirim ulang (2:00)")).toBeDisabled();
      await page.clock.setFixedTime(start + 4 * minute);
      await askAgain(page, "Kirim ulang").click();

      await expect(askAgain(page, "Kirim ulang (56:00)")).toBeDisabled();
      await page.clock.setFixedTime(start + 60 * minute);
      await expect(askAgain(page, "Kirim ulang")).toBeEnabled();
    });

    test("keeps the digits when it fails, and can be tried at once", async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("startRegistration", [
        ok(null),
        fail(503, "E-100004"),
        ok(null),
      ]);
      await page.clock.setFixedTime(start);
      await openCodePage(page);
      await page.keyboard.type("482");
      await page.clock.setFixedTime(start + 2 * minute);
      await askAgain(page, "Kirim ulang").click();

      await expect(message(page)).toHaveText(texts.outage);
      await expect(codeField(page)).toHaveValue("482");
      await expect(askAgain(page, "Kirim ulang")).toBeFocused();
      await checkPage();

      await askAgain(page, "Kirim ulang").click();
      await expect(message(page)).toHaveText(texts.newCode);
    });
  });

  for (const { what, answer, text } of [
    {
      what: "the server is busy",
      answer: fail(429, "E-110009"),
      text: "Server sedang sibuk. Coba lagi sebentar.",
    },
    {
      what: "there were too many requests",
      answer: fail(429, "E-100007", { retryAfterSeconds: 30 }),
      text: "Terlalu sering. Coba lagi dalam 1 menit.",
    },
    {
      what: "the request counts as coming from another site",
      answer: fail(403, "E-110007"),
      text: texts.brokenPage,
    },
  ]) {
    test(`keeps the code for another try when ${what}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("startRegistration", ok(null));
      api.answer("confirmRegistration", [answer, ok(null)]);
      api.answer("createSession", [ok(session())]);
      await openCodePage(page);
      await page.keyboard.type("482190");
      await page.keyboard.press("Enter");

      await expect(message(page)).toHaveText(text);
      await expect(codeField(page)).toHaveValue("482190");
      await expect(codeField(page)).toBeFocused();
      await expect(codeField(page)).not.toHaveAttribute("aria-invalid", "true");
      await checkPage();

      api.answer("getSession", ok(session()));
      await createAccount(page).click();
      await expectSignedIn(page);
    });
  }

  test.describe("when the answer to Buat akun got lost", () => {
    for (const { what, lost, text } of [
      {
        what: "no answer",
        lost: noConnection,
        text: texts.noConnection,
      },
      {
        what: "an outage",
        lost: proxyPage,
        text: texts.outage,
      },
    ]) {
      test(`opens the app on the next try after ${what}`, async ({
        page,
        api,
      }) => {
        api.answer("startRegistration", ok(null));
        api.answer("confirmRegistration", [lost, wrongCode]);
        api.answer("createSession", [ok(session())]);
        await openCodePage(page);
        await sendDigits(page);
        await expect(message(page)).toHaveText(text);
        await expect(codeField(page)).toHaveValue("482190");
        expect(api.requests("createSession")).toEqual([]);

        api.answer("getSession", ok(session()));
        await createAccount(page).click();
        await expectSignedIn(page);
        expect(api.requests("createSession").map(({ body }) => body)).toEqual([
          { email: rina.email, password: rina.password },
        ]);
      });
    }

    test("shows the refused code when there is no account", async ({
      page,
      api,
    }) => {
      api.answer("startRegistration", ok(null));
      api.answer("confirmRegistration", [noConnection, wrongCode]);
      api.answer("createSession", [fail(401, "E-110005")]);
      await openCodePage(page);
      await sendDigits(page);
      await expect(message(page)).toHaveText(texts.noConnection);

      await createAccount(page).click();
      await expect(message(page)).toHaveText(texts.refusedCode);
      await expect(codeField(page)).toHaveAttribute("aria-invalid", "true");
      await expect(codeField(page)).toBeFocused();
    });

    test("does not try to sign in after another code", async ({
      page,
      api,
    }) => {
      api.answer("startRegistration", ok(null));
      api.answer("confirmRegistration", [noConnection, wrongCode]);
      await openCodePage(page);
      await sendDigits(page);
      await expect(message(page)).toHaveText(texts.noConnection);

      await codeField(page).fill("731046");
      await createAccount(page).click();
      await expect(message(page)).toHaveText(texts.refusedCode);
      expect(api.requests("createSession")).toEqual([]);
    });
  });

  test("asks to sign in when the account is ready but sign-in failed", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("startRegistration", ok(null));
    api.answer("confirmRegistration", [ok(null)]);
    api.answer("createSession", [
      fail(429, "E-100007", { retryAfterSeconds: 90 }),
    ]);
    await openCodePage(page);
    await sendDigits(page);

    await expect(page).toHaveTitle("Masuk · Lumio");
    await expect(message(page)).toHaveText("Akun siap. Silakan masuk.");
    await expect(emailField(page)).toHaveValue(rina.email);
    await expect(passwordField(page)).toHaveValue("");
    await expect(passwordField(page)).toBeFocused();
    await checkPage();

    // The code page is not in the history, so Back opens a new sign-up.
    await page.goBack();
    await expect(page).toHaveTitle("Daftar · Lumio");
    await expectFields(page, { businessName: "", email: "", password: "" });
    await expect(message(page)).toHaveCount(0);
  });

  for (const { code, name, field, text } of [
    {
      code: "E-110001",
      name: "email",
      field: emailField,
      text: texts.malformedEmail,
    },
    {
      code: "E-110002",
      name: "password",
      field: passwordField,
      text: "Kata sandi harus 8 sampai 128 karakter.",
    },
    {
      code: "E-110003",
      name: "businessName",
      field: businessNameField,
      text: "Nama usaha ini tidak bisa dipakai. Tulis ulang namanya.",
    },
  ] as const) {
    test(`goes back to the field when Lumio refuses the ${name}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("startRegistration", ok(null));
      api.answer("confirmRegistration", [fail(400, code, { field: name })]);
      await openCodePage(page);
      await sendDigits(page);

      await expect(page).toHaveTitle("Daftar · Lumio");
      await expect(field(page)).toBeFocused();
      await expect(field(page)).toHaveAttribute("aria-invalid", "true");
      await expect(field(page)).toHaveAccessibleDescription(text);
      await expectFields(page, rina);
      await expect(message(page)).toHaveCount(0);
      await checkPage();
    });
  }

  test("uses the same code after the business name is corrected", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", [ok(null)]);
    api.answer("confirmRegistration", [
      fail(400, "E-110003", { field: "businessName" }),
      ok(null),
    ]);
    api.answer("createSession", [ok(session())]);
    await openCodePage(page);
    await sendDigits(page);
    await expect(businessNameField(page)).toBeFocused();

    await businessNameField(page).fill("Kopi Pagi");
    await expect(businessNameField(page)).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await sendCode(page).click();
    await expect(codeField(page)).toBeFocused();
    await codeField(page).fill("482190");
    api.answer("getSession", ok(session()));
    await createAccount(page).click();
    await expectSignedIn(page);
    expect(
      api
        .requests("confirmRegistration")
        .map(({ body }) => [body.code, body.businessName]),
    ).toEqual([
      ["482190", "Kopi Senja"],
      ["482190", "Kopi Pagi"],
    ]);
  });

  test("opens without another file from the server", async ({ page, api }) => {
    api.answer("startRegistration", ok(null));
    await page.goto("/sign-up");
    await fillIn(page);
    await page.route("**/*.{js,css}", (route) => route.abort());
    await sendCode(page).click();

    await expect(codeField(page)).toBeFocused();
    await expect(page.getByText(rina.email)).toBeVisible();
  });

  for (const { what, viewport } of [
    { what: "a phone on its side", viewport: { width: 667, height: 375 } },
    { what: "200% zoom", viewport: { width: 640, height: 400 } },
  ]) {
    test(`shows every message on the low screen of ${what}`, async ({
      page,
      api,
    }) => {
      api.answer("startRegistration", [
        fail(429, "E-110009"),
        ok(null),
        fail(503, "E-100004"),
      ]);
      api.answer("confirmRegistration", [wrongCode]);
      await page.setViewportSize(viewport);
      await page.clock.setFixedTime(start);
      await page.goto("/sign-up");
      await fillIn(page);
      await sendCode(page).click();
      await expect(message(page)).toBeInViewport({ ratio: 1 });

      await sendCode(page).click();
      await codeField(page).pressSequentially("482190");
      await createAccount(page).click();
      await expect(message(page)).toHaveText(texts.refusedCode);
      await expect(message(page)).toBeInViewport({ ratio: 1 });
      await expect(codeField(page)).toBeInViewport({ ratio: 1 });

      await page.clock.setFixedTime(start + 2 * minute);
      await askAgain(page, "Kirim kode baru").click();
      await expect(message(page)).toHaveText(texts.outage);
      await expect(message(page)).toBeInViewport({ ratio: 1 });
    });
  }

  test("goes back with Ganti email and returns without a new code", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", [ok(null)]);
    await page.clock.setFixedTime(start);
    await openCodePage(page);
    await changeEmail(page).click();

    await expect(page).toHaveTitle("Daftar · Lumio");
    await expect(signUpHeading(page)).toBeFocused();
    await expectFields(page, rina);
    await expect(message(page)).toHaveCount(0);

    await page.clock.setFixedTime(start + 18 * second);
    await sendCode(page).click();
    await expect(codeField(page)).toBeFocused();
    await expect(askAgain(page, "Kirim ulang (1:42)")).toBeDisabled();
    expect(api.requests("startRegistration")).toHaveLength(1);
  });

  test("sends a code to another email at once", async ({ page, api }) => {
    const email = "halo@kopisenja.example";
    api.answer("startRegistration", [ok(null), ok(null)]);
    await page.clock.setFixedTime(start);
    await openCodePage(page);
    await page.clock.setFixedTime(start + 18 * second);
    await changeEmail(page).click();
    await emailField(page).fill(email);
    await sendCode(page).click();

    await expect(page.getByText(`ke ${email}.`)).toBeVisible();
    await expect(askAgain(page, "Kirim ulang (2:00)")).toBeDisabled();
    expect(
      api.requests("startRegistration").map(({ body }) => body.email),
    ).toEqual([rina.email, email]);
  });

  test("keeps everything typed with Back and Forward of the browser", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", [ok(null)]);
    await openCodePage(page);

    await page.goBack();
    await expect(page).toHaveTitle("Daftar · Lumio");
    await expectFields(page, rina);

    await page.goForward();
    await expect(codeField(page)).toBeFocused();
    await expect(page.getByText(rina.email)).toBeVisible();
  });

  test("starts over with an empty form after a reload", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("startRegistration", ok(null));
    await openCodePage(page);
    await page.reload();

    await expect(page).toHaveURL("/sign-up");
    await expect(message(page)).toHaveText(
      "Halaman dimuat ulang. Isi lagi datamu untuk lanjut.",
    );
    await expectFields(page, { businessName: "", email: "", password: "" });
    await checkPage();
  });

  test("Back from a restarted sign-up opens the page before it", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    await expect(page).toHaveTitle("Masuk · Lumio");
    await page.goto("/sign-up/verify");
    await expect(message(page)).toBeVisible();
    await page.goBack();
    await expect(page).toHaveTitle("Masuk · Lumio");
  });

  test("leaves nothing typed in the address or the browser storage", async ({
    page,
    api,
  }) => {
    api.answer("startRegistration", ok(null));
    await openCodePage(page);

    const kept = await keptInBrowser(page);
    for (const typed of Object.values(rina)) expect(kept).not.toContain(typed);
  });
});
