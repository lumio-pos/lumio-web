import type { Page } from "@playwright/test";
import { session } from "../../src/testing/session.ts";
import { fail, held, noConnection, ok, proxyPage } from "./answers.ts";
import { expect, expectSignedIn, keptInBrowser, test } from "./test.ts";

const email = "siti@warungsiti.example";
const password = "teh-manis-sore";
const token =
  "3f9a1c5e7b2d40869e1a7c3b5d8f02a46c9e1b7d3a5f80c2e4b6d9a1c3e5f708";
const secondToken = "0c".repeat(32);

const start = Date.parse("2026-12-23T10:00:00+07:00");
const seconds = 1000;
const minutes = 60 * seconds;

const failures = [
  {
    cause: "there is no internet",
    answer: noConnection,
    text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  },
  {
    cause: "the database of Lumio is down",
    answer: fail(503, "E-100004"),
    text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
  {
    cause: "Lumio cannot be reached behind its proxy",
    answer: proxyPage,
    text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
  {
    cause: "there were too many requests",
    answer: fail(429, "E-100007", { retryAfterSeconds: 90 }),
    text: "Terlalu sering. Coba lagi dalam 2 menit.",
  },
  {
    cause: "the request counts as coming from another site",
    answer: fail(403, "E-110007"),
    text: "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
  },
  {
    cause: "the request has the wrong shape",
    answer: fail(400, "E-100005"),
    text: "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
  },
];

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });

/** What a screen reader says when the field with the error has the focus. */
const spokenError = (page: Page, text: string) =>
  page.getByRole("status").getByRole("img", { name: text, exact: true });

async function sendLink(page: Page, address: string) {
  await field(page, "Email").fill(address);
  // Playwright's Firefox now and then loses a mouse press right after the page
  // has opened.
  await page.keyboard.press("Enter");
  await expect(heading(page, "Cek email kamu")).toBeVisible();
}

async function savePassword(page: Page, value: string, repeat = value) {
  await field(page, "Kata sandi baru").fill(value);
  await field(page, "Ulangi kata sandi").fill(repeat);
  await page.keyboard.press("Enter");
}

test.describe("Forgot password", () => {
  test("asks for the email, with the cursor in the field", async ({
    page,
    checkPage,
  }) => {
    await page.goto("/forgot-password");

    await expect(page).toHaveTitle("Lupa kata sandi · Lumio");
    await expect(heading(page, "Lupa kata sandi?")).toBeVisible();
    await expect(
      page.getByText(
        "Masukkan email akunmu. Kami kirim link untuk membuat kata sandi baru.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(field(page, "Email")).toBeFocused();
    await expect(field(page, "Email")).toHaveValue("");
    await expect(field(page, "Email")).toHaveAttribute(
      "autocomplete",
      "username",
    );
    await expect(button(page, "Kirim link")).toBeEnabled();
    await expect(
      page.getByText("Semua outlet dalam satu layar", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await checkPage();
  });

  test("sends the link with the keyboard only", async ({ page, api, tab }) => {
    api.answer("requestPasswordReset", [ok(null)]);
    await page.goto("/forgot-password");
    await expect(field(page, "Email")).toBeFocused();

    await page.keyboard.type(email);
    await page.keyboard.press(tab);
    await expect(button(page, "Kirim link")).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(heading(page, "Cek email kamu")).toBeFocused();
    expect(
      api.requests("requestPasswordReset").map(({ body }) => body),
    ).toEqual([{ email }]);
  });

  test("goes back to sign-in", async ({ page }) => {
    await page.goto("/forgot-password");

    await link(page, "Kembali ke halaman masuk").focus();
    await page.keyboard.press("Enter");

    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
  });

  test("says that it loads when only a part of its code has arrived", async ({
    page,
  }) => {
    const form = held(ok(null));
    await page.route("**/assets/forgot-password.index-*.js", async (route) => {
      await form.released;
      await route.continue();
    });
    await page.goto("/forgot-password", { waitUntil: "commit" });

    await expect(page.getByRole("status").getByLabel("Memuat")).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    form.release();
    await expect(field(page, "Email")).toBeFocused();
    await expect(page.getByLabel("Memuat")).toHaveCount(0);
  });

  test("shows that the link is being sent and sends it once", async ({
    page,
    api,
    checkPage,
  }) => {
    const answer = held(ok(null));
    api.answer("requestPasswordReset", [answer]);
    await page.goto("/forgot-password");
    await field(page, "Email").fill(email);
    await page.keyboard.press("Enter");

    await expect(page.getByRole("button", { name: "Memuat" })).toBeDisabled();
    await expect(field(page, "Email")).not.toBeEditable();
    await expect(field(page, "Email")).toHaveValue(email);
    await expect(field(page, "Email")).toBeFocused();
    await expect(link(page, "Kembali ke halaman masuk")).toBeDisabled();
    await page.keyboard.press("Enter");
    await checkPage();

    answer.release();
    await expect(heading(page, "Cek email kamu")).toBeVisible();
    expect(api.requests("requestPasswordReset")).toHaveLength(1);
  });

  test("says what is wrong with the email after a press, not while typing", async ({
    page,
    api,
    checkPage,
    tab,
  }) => {
    await page.goto("/forgot-password");
    const input = field(page, "Email");
    await input.fill("siti");
    await page.keyboard.press(tab);
    await expect(button(page, "Kirim link")).toBeFocused();
    await expect(input).not.toHaveAttribute("aria-invalid", "true");

    await input.fill("");
    await button(page, "Kirim link").click();
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription(/Tulis email kamu\./);
    await checkPage();

    const malformed = "Tulis email lengkap, misalnya nama@gmail.com.";
    for (const address of ["siti@warungsiti", `${"s".repeat(250)}@a.id`]) {
      await input.fill(address);
      await expect(page.getByText(malformed, { exact: true })).toBeVisible();
    }
    await page.keyboard.press("Enter");
    await expect(input).toBeFocused();
    await expect(spokenError(page, malformed)).toBeAttached();
    await checkPage();

    await input.fill(email);
    await expect(page.getByText(malformed, { exact: true })).toHaveCount(0);
    await expect(input).not.toHaveAttribute("aria-invalid", "true");
    expect(api.requests("requestPasswordReset")).toEqual([]);
  });

  test("marks an email that only Lumio refuses", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer(
      "requestPasswordReset",
      fail(400, "E-110001", { field: "email" }),
    );
    await page.goto("/forgot-password");
    const input = field(page, "Email");
    await input.fill("siti..siti@warungsiti.example");
    await button(page, "Kirim link").press("Enter");

    await expect(input).toHaveAccessibleDescription(
      /Tulis email lengkap, misalnya nama@gmail\.com\./,
    );
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("siti..siti@warungsiti.example");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await checkPage();
  });

  for (const { cause, answer, text } of failures) {
    test(`keeps the email and says what to do when ${cause}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("requestPasswordReset", answer);
      await page.goto("/forgot-password");
      await field(page, "Email").fill(email);
      await page.keyboard.press("Enter");

      await expect(page.getByRole("alert")).toHaveText(text);
      await expect(field(page, "Email")).toHaveValue(email);
      await expect(field(page, "Email")).toBeFocused();
      await expect(button(page, "Kirim link")).toBeEnabled();
      await checkPage();
    });
  }

  test("tries again after a failure, without the old message", async ({
    page,
    api,
  }) => {
    const second = held(noConnection);
    api.answer("requestPasswordReset", [noConnection, second, ok(null)]);
    await page.goto("/forgot-password");
    await field(page, "Email").fill(email);

    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Memuat" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    second.release();
    await expect(page.getByRole("alert")).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(heading(page, "Cek email kamu")).toBeVisible();
  });

  test("takes the message away when the wait after too many requests is over", async ({
    page,
    api,
  }) => {
    api.answer(
      "requestPasswordReset",
      fail(429, "E-100007", { retryAfterSeconds: 90 }),
    );
    await page.clock.install();
    await page.goto("/forgot-password");
    await field(page, "Email").fill(email);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();

    await page.clock.fastForward("01:00");
    await expect(page.getByRole("alert")).toHaveText(
      "Terlalu sering. Coba lagi dalam 2 menit.",
    );
    await page.clock.fastForward("00:30");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(field(page, "Email")).toHaveValue(email);
  });

  test("opens the app for someone who is already signed in", async ({
    page,
    api,
  }) => {
    const answer = held(ok(session()));
    api.answer("getSession", answer);
    await page.goto("/forgot-password");
    await expect(field(page, "Email")).toBeFocused();
    const pagesBefore = await page.evaluate(() => history.length);

    answer.release();

    await expectSignedIn(page);
    await expect(page).toHaveURL("/");
    expect(await page.evaluate(() => history.length)).toBe(pagesBefore);
  });
});

test.describe("Forgot password, link sent", () => {
  test("tells to check the email without telling whether it has an account", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("requestPasswordReset", ok(null));
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);

    await expect(page).toHaveTitle("Cek email kamu · Lumio");
    await expect(page).toHaveURL("/forgot-password/sent");
    await expect(heading(page, "Cek email kamu")).toBeFocused();
    await expect(
      page.getByText(
        `Kalau ${email} terdaftar, kami sudah mengirim link untuk membuat kata sandi baru. Link berlaku 30 menit. Belum masuk? Cek folder spam, dan pakai link dari email terbaru.`,
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByText("Tidak dapat email?", { exact: true }),
    ).toBeVisible();
    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();
    await expect(
      page.getByText("Link bisa diminta paling banyak 3 kali dalam 15 menit.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await checkPage();

    await link(page, "Kembali ke halaman masuk").focus();
    await page.keyboard.press("Enter");
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
  });

  test("opens without loading more code, which could fail", async ({
    page,
    api,
  }) => {
    api.answer("requestPasswordReset", [ok(null)]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await expect(field(page, "Email")).toBeFocused();
    await page.route("**/assets/*.js", (route) => route.abort());
    await sendLink(page, email);

    await expect(page.getByText(`Kalau ${email} terdaftar`)).toBeVisible();
    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();
  });

  test("counts down to the next request", async ({ page, api, checkPage }) => {
    api.answer("requestPasswordReset", [ok(null)]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);
    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();

    await page.clock.setFixedTime(start + 18 * seconds);
    await expect(button(page, "Kirim lagi (1:42)")).toBeDisabled();
    await page.clock.setFixedTime(start + 119 * seconds);
    await expect(button(page, "Kirim lagi (0:01)")).toBeDisabled();
    await page.clock.setFixedTime(start + 2 * minutes);
    await expect(button(page, "Kirim lagi")).toBeEnabled();
    await checkPage();
  });

  test("asks for another link with the keyboard only", async ({
    page,
    api,
    checkPage,
    tab,
  }) => {
    const answer = held(ok(null));
    api.answer("requestPasswordReset", [ok(null), answer]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);
    await page.clock.setFixedTime(start + 2 * minutes);
    await expect(button(page, "Kirim lagi")).toBeEnabled();

    await expect(heading(page, "Cek email kamu")).toBeFocused();
    await page.keyboard.press(tab);
    await expect(link(page, "Kembali ke halaman masuk")).toBeFocused();
    await page.keyboard.press(tab);
    await expect(button(page, "Kirim lagi")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Memuat" })).toBeFocused();
    await expect(link(page, "Kembali ke halaman masuk")).toBeDisabled();
    await page.keyboard.press("Enter");
    answer.release();

    await expect(page.getByRole("alert")).toHaveText(
      "Cek email kamu. Pakai link dari email terbaru.",
    );
    await expect(heading(page, "Cek email kamu")).toBeFocused();
    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();
    await checkPage();
    expect(
      api.requests("requestPasswordReset").map(({ body }) => body),
    ).toEqual([{ email }, { email }]);
  });

  test("a double click asks for one more link", async ({ page, api }) => {
    const answer = held(ok(null));
    api.answer("requestPasswordReset", [ok(null), answer]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);
    await page.clock.setFixedTime(start + 2 * minutes);

    await button(page, "Kirim lagi").dblclick();
    await expect(page.getByRole("button", { name: "Memuat" })).toBeVisible();
    answer.release();

    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();
    expect(api.requests("requestPasswordReset")).toHaveLength(2);
  });

  test("waits for the rest of the 15 minutes after the third link", async ({
    page,
    api,
  }) => {
    api.answer("requestPasswordReset", [ok(null), ok(null), ok(null)]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);

    await page.clock.setFixedTime(start + 2 * minutes);
    await button(page, "Kirim lagi").click();
    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();
    await page.clock.setFixedTime(start + 4 * minutes);
    await button(page, "Kirim lagi").click();
    await expect(button(page, "Kirim lagi (11:00)")).toBeDisabled();

    await page.clock.setFixedTime(start + 15 * minutes);
    await expect(button(page, "Kirim lagi")).toBeEnabled();
  });

  test("can ask again at once when the request for another link failed", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("requestPasswordReset", [ok(null), noConnection, ok(null)]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);
    await page.clock.setFixedTime(start + 2 * minutes);

    await button(page, "Kirim lagi").press("Enter");
    await expect(page.getByRole("alert")).toHaveText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    );
    await expect(button(page, "Kirim lagi")).toBeEnabled();
    await expect(button(page, "Kirim lagi")).toBeFocused();
    await checkPage();

    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toHaveText(
      "Cek email kamu. Pakai link dari email terbaru.",
    );
  });

  test("keeps the wait of an email that is typed again, and gives another email its own", async ({
    page,
    api,
  }) => {
    api.answer("requestPasswordReset", [ok(null), ok(null)]);
    await page.clock.setFixedTime(start);
    await page.goto("/forgot-password");
    await sendLink(page, email);

    await page.goBack();
    await page.clock.setFixedTime(start + 18 * seconds);
    await sendLink(page, email);
    await expect(button(page, "Kirim lagi (1:42)")).toBeDisabled();
    expect(api.requests("requestPasswordReset")).toHaveLength(1);

    await page.goBack();
    await sendLink(page, "budi@kopi.example");
    await expect(button(page, "Kirim lagi (2:00)")).toBeDisabled();
    expect(
      api.requests("requestPasswordReset").map(({ body }) => body),
    ).toEqual([{ email }, { email: "budi@kopi.example" }]);
  });

  test("starts over with the email after a reload", async ({ page, api }) => {
    api.answer("requestPasswordReset", ok(null));
    await page.goto("/sign-in");
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await page.goto("/forgot-password/sent");

    await expect(field(page, "Email")).toBeFocused();
    await expect(page).toHaveURL("/forgot-password");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.goBack();
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();

    await page.goto("/forgot-password");
    await sendLink(page, email);
    await page.reload();
    await expect(field(page, "Email")).toBeFocused();
    await expect(field(page, "Email")).toHaveValue("");
    await expect(page).toHaveURL("/forgot-password");
  });
});

test.describe("New password", () => {
  test("asks for the new password twice, with the cursor in the first field", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto(`/reset-password#token=${token}`);

    await expect(page).toHaveTitle("Buat kata sandi baru · Lumio");
    await expect(heading(page, "Buat kata sandi baru")).toBeVisible();
    await expect(
      page.getByText(
        "Setelah disimpan, kamu keluar dari semua perangkat dan perlu masuk lagi.",
        { exact: true },
      ),
    ).toBeVisible();
    const first = field(page, "Kata sandi baru");
    await expect(first).toBeFocused();
    await expect(first).toHaveValue("");
    await expect(first).toHaveAccessibleDescription(/Minimal 8 karakter\./);
    await expect(first).toHaveAttribute("placeholder", "Buat kata sandi baru");
    await expect(first).toHaveAttribute("autocomplete", "new-password");
    const repeat = field(page, "Ulangi kata sandi");
    await expect(repeat).toHaveValue("");
    await expect(repeat).toHaveAttribute(
      "placeholder",
      "Tulis ulang kata sandi baru",
    );
    await expect(repeat).toHaveAttribute("autocomplete", "new-password");
    await expect(button(page, "Simpan kata sandi")).toBeEnabled();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await checkPage();
    expect(api.requests("confirmPasswordReset")).toEqual([]);
  });

  test("saves the password with the keyboard only and asks to sign in with it", async ({
    page,
    api,
    checkPage,
    tab,
  }) => {
    api.answer("confirmPasswordReset", [ok(null)]);
    await page.goto("/forgot-password");
    await expect(heading(page, "Lupa kata sandi?")).toBeVisible();
    await page.goto(`/reset-password#token=${token}`);
    await expect(field(page, "Kata sandi baru")).toBeFocused();

    // The spaces belong to the password.
    await page.keyboard.type(` ${password} `);
    await page.keyboard.press(tab);
    await expect(button(page, "Tampilkan kata sandi baru")).toBeFocused();
    await page.keyboard.press(tab);
    await expect(field(page, "Ulangi kata sandi")).toBeFocused();
    await page.keyboard.type(` ${password} `);
    await page.keyboard.press(tab);
    await expect(
      button(page, "Tampilkan kata sandi yang diulang"),
    ).toBeFocused();
    await page.keyboard.press(tab);
    await expect(button(page, "Simpan kata sandi")).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("alert")).toHaveText(
      "Kata sandi baru tersimpan. Silakan masuk.",
    );
    await expect(page).toHaveURL("/sign-in");
    await expect(page).toHaveTitle("Masuk · Lumio");
    await expect(field(page, "Email")).toHaveValue("");
    await expect(field(page, "Email")).toBeFocused();
    await expect(field(page, "Email")).toHaveAccessibleDescription(
      /Kata sandi baru tersimpan\. Silakan masuk\./,
    );
    await checkPage();
    expect(
      api.requests("confirmPasswordReset").map(({ body }) => body),
    ).toEqual([{ token, password: ` ${password} ` }]);

    await page.goBack();
    await expect(heading(page, "Lupa kata sandi?")).toBeVisible();
  });

  test("shows each password on request", async ({ page, checkPage }) => {
    await page.goto(`/reset-password#token=${token}`);
    const first = field(page, "Kata sandi baru");
    const repeat = field(page, "Ulangi kata sandi");
    await repeat.fill(password);
    await first.fill(password);

    await button(page, "Tampilkan kata sandi baru").click();
    await expect(first).toHaveAttribute("type", "text");
    await expect(first).toBeFocused();
    await expect(repeat).toHaveAttribute("type", "password");
    await checkPage();

    await page.getByRole("button", { name: /^Tampilkan/ }).click();
    await expect(repeat).toHaveAttribute("type", "text");
    await button(page, "Sembunyikan kata sandi baru").click();
    await expect(first).toHaveAttribute("type", "password");
  });

  test("hides the passwords while saving and saves once", async ({
    page,
    api,
    checkPage,
  }) => {
    const answer = held(ok(null));
    api.answer("confirmPasswordReset", [answer]);
    await page.goto(`/reset-password#token=${token}`);
    await button(page, "Tampilkan kata sandi baru").click();
    await savePassword(page, password);

    await expect(page.getByRole("button", { name: "Memuat" })).toBeDisabled();
    for (const name of ["Kata sandi baru", "Ulangi kata sandi"]) {
      await expect(field(page, name)).not.toBeEditable();
      await expect(field(page, name)).toHaveAttribute("type", "password");
      await expect(field(page, name)).toHaveValue(password);
    }
    const eyes = page.getByRole("button", { name: /^Tampilkan/ });
    await expect(eyes).toHaveCount(2);
    await expect(eyes.first()).toBeDisabled();
    await expect(eyes.last()).toBeDisabled();
    await expect(field(page, "Ulangi kata sandi")).toBeFocused();
    await page.keyboard.press("Enter");
    await checkPage();

    answer.release();
    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("confirmPasswordReset")).toHaveLength(1);
  });

  test("says what is wrong with the passwords after a press, not while typing", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto(`/reset-password#token=${token}`);
    const first = field(page, "Kata sandi baru");
    const repeat = field(page, "Ulangi kata sandi");
    const tooShort = page.getByText(
      "Kata sandi terlalu pendek. Pakai minimal 8 karakter.",
      { exact: true },
    );
    const tooLong = page.getByText(
      "Kata sandi terlalu panjang. Pakai maksimal 128 karakter.",
      { exact: true },
    );
    const different = page.getByText(
      "Kata sandi belum sama. Tulis ulang yang sama persis.",
      { exact: true },
    );

    await first.fill("teh");
    await repeat.fill("kopi");
    await first.focus();
    await expect(first).toHaveAccessibleDescription(/Minimal 8 karakter\./);
    await expect(first).not.toHaveAttribute("aria-invalid", "true");
    await expect(repeat).not.toHaveAttribute("aria-invalid", "true");

    await first.fill("");
    await repeat.fill("");
    await button(page, "Simpan kata sandi").click();
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute("aria-invalid", "true");
    await expect(first).toHaveAccessibleDescription(
      /Kata sandi terlalu pendek\. Pakai minimal 8 karakter\./,
    );
    await expect(
      page.getByText("Minimal 8 karakter.", { exact: true }),
    ).toHaveCount(0);
    await expect(repeat).toHaveAttribute("aria-invalid", "true");
    await expect(repeat).toHaveAccessibleDescription(
      /Kata sandi belum sama\. Tulis ulang yang sama persis\./,
    );
    await checkPage();

    await first.fill("a".repeat(129));
    await expect(tooLong).toBeVisible();
    // Seven characters for a person, fourteen for JavaScript.
    await first.fill("🍵".repeat(7));
    await expect(tooShort).toBeVisible();
    await first.fill(password);
    await expect(first).not.toHaveAttribute("aria-invalid", "true");

    await repeat.fill(`${password} `);
    await page.keyboard.press("Enter");
    await expect(different).toBeVisible();
    await expect(repeat).toBeFocused();
    await expect(
      spokenError(page, "Kata sandi belum sama. Tulis ulang yang sama persis."),
    ).toBeAttached();
    expect(api.requests("confirmPasswordReset")).toEqual([]);

    await repeat.fill(password);
    await expect(different).toHaveCount(0);
  });

  test("can use the link again after Lumio refused the password", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("confirmPasswordReset", [
      fail(400, "E-110002", { field: "password" }),
      ok(null),
    ]);
    await page.goto(`/reset-password#token=${token}`);
    await savePassword(page, password);

    const first = field(page, "Kata sandi baru");
    await expect(first).toHaveAccessibleDescription(
      /Kata sandi harus 8 sampai 128 karakter\./,
    );
    await expect(first).toHaveAttribute("aria-invalid", "true");
    await expect(first).toBeFocused();
    await expect(first).toHaveValue(password);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await checkPage();

    await savePassword(page, "kopi-tubruk-pagi");
    await expect(page).toHaveURL("/sign-in");
    expect(
      api.requests("confirmPasswordReset").map(({ body }) => body),
    ).toEqual([
      { token, password },
      { token, password: "kopi-tubruk-pagi" },
    ]);
  });

  for (const { cause, answer, text } of [
    ...failures,
    {
      cause: "the server is busy",
      answer: fail(429, "E-110009"),
      text: "Server sedang sibuk. Coba lagi sebentar.",
    },
  ]) {
    test(`keeps the passwords and says what to do when ${cause}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("confirmPasswordReset", answer);
      await page.goto(`/reset-password#token=${token}`);
      await savePassword(page, password);

      await expect(page.getByRole("alert")).toHaveText(text);
      await expect(field(page, "Kata sandi baru")).toHaveValue(password);
      await expect(field(page, "Ulangi kata sandi")).toHaveValue(password);
      await expect(field(page, "Ulangi kata sandi")).toBeFocused();
      await expect(button(page, "Simpan kata sandi")).toBeEnabled();
      await checkPage();
    });
  }

  test("still works after a failure and a reload", async ({ page, api }) => {
    api.answer("confirmPasswordReset", [proxyPage, ok(null)]);
    await page.goto(`/reset-password#token=${token}`);
    await savePassword(page, password);
    await expect(page.getByRole("alert")).toBeVisible();

    await page.reload();
    await expect(field(page, "Kata sandi baru")).toBeFocused();
    await expect(field(page, "Kata sandi baru")).toHaveValue("");
    await savePassword(page, password);

    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("confirmPasswordReset").at(-1)?.body.token).toBe(token);
  });

  test("starts with empty fields when a second link opens in the same tab", async ({
    page,
    api,
  }) => {
    api.answer("confirmPasswordReset", [ok(null)]);
    await page.goto(`/reset-password#token=${token}`);
    await field(page, "Kata sandi baru").fill("dari-link-pertama");
    await field(page, "Ulangi kata sandi").fill("dari-link-pertama");

    await page.goto(`/reset-password#token=${secondToken}`);
    await expect(field(page, "Kata sandi baru")).toHaveValue("");
    await expect(field(page, "Ulangi kata sandi")).toHaveValue("");
    await expect(field(page, "Kata sandi baru")).toBeFocused();
    await savePassword(page, password);

    await expect(page).toHaveURL("/sign-in");
    expect(
      api.requests("confirmPasswordReset").map(({ body }) => body),
    ).toEqual([{ token: secondToken, password }]);
  });

  test("leaves no token behind in the browser", async ({ page, api }) => {
    api.answer("confirmPasswordReset", ok(null));
    const expectNoToken = async () => {
      const kept = await keptInBrowser(page);
      expect(kept).not.toContain(token);
      expect(kept).not.toContain(secondToken);
    };
    await page.goto(`/reset-password#token=${token}`);
    await expect(field(page, "Kata sandi baru")).toBeFocused();
    await page.goto(`/reset-password#token=${secondToken}`);
    await expect(field(page, "Kata sandi baru")).toBeFocused();

    await page.goto("/forgot-password");
    await expect(field(page, "Email")).toBeFocused();
    await expectNoToken();

    await page.goto(`/reset-password#token=${token}`);
    await savePassword(page, password);
    // The address changes before the page is there, and Firefox cannot reload
    // while the page still loads.
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
    await expectNoToken();
    await page.reload();
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await expectNoToken();
  });

  test("works in a browser that is still signed in, and signs it out", async ({
    page,
    api,
  }) => {
    api.answer("getSession", ok(session()));
    api.answer("confirmPasswordReset", ok(null));
    await page.goto(`/reset-password#token=${token}`);
    await field(page, "Kata sandi baru").fill(password);
    await field(page, "Ulangi kata sandi").fill(password);
    await expect(heading(page, "Buat kata sandi baru")).toBeVisible();

    // The new password ends every session.
    api.answer("getSession", fail(401, "E-110006"));
    await page.keyboard.press("Enter");

    await expect(page.getByRole("alert")).toHaveText(
      "Kata sandi baru tersimpan. Silakan masuk.",
    );
    await expect(page).toHaveURL("/sign-in");
    await expect(field(page, "Email")).toHaveValue("");
  });
});

test.describe("New password, link no longer valid", () => {
  test("offers a new link when the link is used or expired", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer(
      "confirmPasswordReset",
      fail(400, "E-110008", { field: "token" }),
    );
    await page.goto("/sign-in");
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await page.goto(`/reset-password#token=${token}`);
    await savePassword(page, password);

    await expect(heading(page, "Link sudah tidak berlaku")).toBeFocused();
    await expect(page).toHaveTitle("Link sudah tidak berlaku · Lumio");
    await expect(
      page.getByText(
        "Link untuk membuat kata sandi baru hanya berlaku 30 menit dan sekali pakai. Minta link baru untuk lanjut.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await checkPage();

    await link(page, "Minta link baru").focus();
    await page.keyboard.press("Enter");
    await expect(field(page, "Email")).toBeFocused();
    await expect(page).toHaveURL("/forgot-password");

    // The dead link is gone from the history.
    await page.goBack();
    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
  });

  test("shows at once that a link that was cut off does not work", async ({
    page,
    api,
  }) => {
    await page.goto(`/reset-password#token=${token.slice(0, -1)}`);

    await expect(heading(page, "Link sudah tidak berlaku")).toBeFocused();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    expect(api.requests("confirmPasswordReset")).toEqual([]);
  });

  test("goes back to sign-in", async ({ page }) => {
    await page.goto("/reset-password");

    await link(page, "Kembali ke halaman masuk").focus();
    await page.keyboard.press("Enter");

    await expect(heading(page, "Masuk ke Lumio")).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
  });

  test("shows the form again when a new link opens in the same tab", async ({
    page,
    api,
  }) => {
    api.answer("confirmPasswordReset", [
      fail(400, "E-110008", { field: "token" }),
      ok(null),
    ]);
    await page.goto(`/reset-password#token=${token}`);
    await savePassword(page, password);
    await expect(heading(page, "Link sudah tidak berlaku")).toBeVisible();

    await page.goto(`/reset-password#token=${secondToken}`);
    await expect(page).toHaveTitle("Buat kata sandi baru · Lumio");
    await expect(field(page, "Kata sandi baru")).toBeFocused();
    await savePassword(page, password);

    await expect(page).toHaveURL("/sign-in");
    expect(api.requests("confirmPasswordReset").at(-1)?.body.token).toBe(
      secondToken,
    );
  });
});

test.describe("On a phone", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("fits a long email address", async ({ page, api, checkPage }) => {
    const longEmail = `${"warung-siti-".repeat(5)}@${"cabang-bandung-".repeat(3)}1.example`;
    api.answer("requestPasswordReset", ok(null));
    await page.goto("/forgot-password");
    await expect(field(page, "Email")).toBeFocused();
    await expect(
      page.getByText("Semua outlet dalam satu layar", { exact: true }),
    ).toBeHidden();
    await checkPage();

    await sendLink(page, longEmail);
    await expect(page.getByText(longEmail)).toBeVisible();
    await checkPage();
  });

  test("fits the form for a new password", async ({ page, checkPage }) => {
    await page.goto(`/reset-password#token=${token}`);
    await expect(field(page, "Kata sandi baru")).toBeFocused();
    await checkPage();
  });

  test("fits the page of a dead link", async ({ page, checkPage }) => {
    await page.goto("/reset-password");
    await expect(heading(page, "Link sudah tidak berlaku")).toBeVisible();
    await checkPage();
  });
});
