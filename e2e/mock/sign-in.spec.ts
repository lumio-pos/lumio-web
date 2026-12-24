import type { Page } from "@playwright/test";
import { session } from "../../src/testing/session.ts";
import { fail, held, noConnection, ok, proxyPage } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

const email = "siti@warungsiti.example";
const password = "kopi-tubruk-pagi";

function signInForm(page: Page) {
  return {
    email: page.getByRole("textbox", { name: "Email" }),
    password: page.getByRole("textbox", { name: "Kata sandi" }),
    submit: page.getByRole("button", { name: "Masuk" }),
    // Its own locator: a progress bar does not count in the name of the button.
    spinner: page.getByRole("button", { name: "Masuk" }).getByLabel("Memuat"),
  };
}

async function fillAndSend(page: Page) {
  const form = signInForm(page);
  await form.email.fill(email);
  await form.password.fill(password);
  await page.keyboard.press("Enter");
  return form;
}

test.describe("Sign in page", () => {
  test("opens empty, with the heading in focus", async ({
    page,
    checkPage,
  }) => {
    await page.clock.setFixedTime("2027-03-01T10:00:00+07:00");
    await page.goto("/sign-in");

    await expect(page).toHaveTitle("Masuk · Lumio");
    await expect(
      page.getByRole("heading", { name: "Masuk ke Lumio" }),
    ).toBeFocused();
    await expect(page.getByText("Pakai akun back office kamu.")).toBeVisible();

    const form = signInForm(page);
    await expect(form.email).toHaveValue("");
    await expect(form.email).toHaveAttribute("placeholder", "nama@usahamu.com");
    await expect(form.email).toHaveAttribute("autocomplete", "username");
    await expect(form.password).toHaveValue("");
    await expect(form.password).toHaveAttribute(
      "placeholder",
      "Minimal 8 karakter",
    );
    await expect(form.password).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    await expect(form.submit).toBeEnabled();
    await expect(page.getByRole("alert")).toHaveCount(0);

    await expect(
      page.getByRole("link", { name: "Lupa kata sandi?" }),
    ).toHaveAttribute("href", "/forgot-password");
    await expect(page.getByText("Belum punya akun?")).toBeVisible();
    await expect(page.getByRole("link", { name: "Daftar" })).toHaveAttribute(
      "href",
      "/sign-up",
    );
    await expect(page.getByText("© 2027 Lumio")).toBeVisible();
    await checkPage();
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
  ]) {
    test(`fits on a screen of ${viewport.width} by ${viewport.height}`, async ({
      page,
      checkPage,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto("/sign-in");

      for (const part of [
        page.getByText("Lumio", { exact: true }),
        page.getByRole("heading", { name: "Masuk ke Lumio" }),
        page.getByRole("link", { name: "Daftar" }),
        page.getByText(/^© \d{4} Lumio$/),
        page.getByText("Semua outlet dalam satu layar"),
        page.getByText(
          "Atur produk, harga, staf, dan lihat laporan penjualan dari browser mana pun.",
        ),
      ]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      const mark = page.getByRole("banner").locator("svg");
      expect(await mark.boundingBox()).toEqual({
        x: 64,
        y: 40,
        width: 32,
        height: 32,
      });
      await checkPage();
    });
  }

  test("leaves the picture out on a phone", async ({ page, checkPage }) => {
    const pictures: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      // The tab has its icon at every width, and only Firefox reports it.
      if (request.resourceType() === "image" && pathname !== "/favicon.svg") {
        pictures.push(pathname);
      }
    });
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/sign-in");

    await expect(signInForm(page).submit).toBeVisible();
    await expect(page.getByText("Semua outlet dalam satu layar")).toBeHidden();
    await checkPage();
    expect(pictures).toEqual([]);
  });

  test("leads to sign-up", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("link", { name: "Daftar" }).click();
    await expect(page).toHaveTitle("Daftar · Lumio");
  });

  test("signs in with the keyboard only", async ({ page, api, tab }) => {
    const answer = held(ok(session()));
    api.answer("createSession", [answer]);
    await page.goto("/sign-in");
    await expect(
      page.getByRole("heading", { name: "Masuk ke Lumio" }),
    ).toBeFocused();
    const form = signInForm(page);

    await page.keyboard.press(tab);
    await expect(form.email).toBeFocused();
    await page.keyboard.type(email);
    await page.keyboard.press(tab);
    await expect(form.password).toBeFocused();
    await page.keyboard.type(password);
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("button", { name: "Tampilkan kata sandi" }),
    ).toBeFocused();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("button", { name: "Sembunyikan kata sandi" }),
    ).toBeFocused();
    await expect(form.password).toHaveAttribute("type", "text");
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("link", { name: "Lupa kata sandi?" }),
    ).toBeFocused();
    await page.keyboard.press(tab);
    await expect(form.submit).toBeFocused();
    await page.keyboard.press(tab);
    await expect(page.getByRole("link", { name: "Daftar" })).toBeFocused();
    await page.keyboard.press(`Shift+${tab}`);

    api.answer("getSession", ok(session()));
    await page.keyboard.press("Enter");
    await expect(form.spinner).toBeVisible();
    await expect(form.submit).toBeFocused();
    await page.keyboard.press("Enter");
    answer.release();

    await expectSignedIn(page);
    expect(api.requests("createSession")).toHaveLength(1);
  });

  test("shows the password with the mouse and keeps the caret in place", async ({
    page,
    checkPage,
  }) => {
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.password.fill("kopi-pagi");
    await form.password.press("ArrowLeft");
    await expect(form.password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
    await expect(form.password).toHaveAttribute("type", "text");
    await expect(form.password).toBeFocused();
    await page.keyboard.type("X");
    await expect(form.password).toHaveValue("kopi-pagXi");
    await checkPage();

    await page.getByRole("button", { name: "Sembunyikan kata sandi" }).click();
    await expect(form.password).toHaveAttribute("type", "password");
    await expect(form.password).toBeFocused();
  });

  test("sends the email without outer spaces and the password as typed", async ({
    page,
    api,
  }) => {
    api.answer("createSession", ok(session()));
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.email.click();
    await page.keyboard.type(` ${email} `);
    await form.password.fill(" kopi ");
    api.answer("getSession", ok(session()));
    await form.submit.click();

    await expect(page).toHaveURL("/");
    expect(api.requests("createSession").map(({ body }) => body)).toEqual([
      { email, password: " kopi " },
    ]);
  });

  test("locks the form while signing in", async ({ page, api, checkPage }) => {
    const answer = held(ok(session()));
    api.answer("createSession", [answer]);
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.email.fill(email);
    await form.password.fill(password);
    await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
    api.answer("getSession", ok(session()));
    await form.password.press("Enter");

    await expect(form.spinner).toBeVisible();
    await expect(form.submit).toBeDisabled();
    await expect(form.email).toHaveValue(email);
    await expect(form.email).not.toBeEditable();
    await expect(form.password).toHaveValue(password);
    await expect(form.password).not.toBeEditable();
    await expect(form.password).toBeFocused();
    await expect(form.password).toHaveAttribute("type", "password");
    await expect(
      page.getByRole("button", { name: "Tampilkan kata sandi" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("link", { name: "Lupa kata sandi?" }),
    ).toBeDisabled();
    await expect(page.getByRole("link", { name: "Daftar" })).toBeDisabled();
    await checkPage();

    answer.release();
    await expect(page).toHaveURL("/");
  });

  test("asks for what is missing only after the first try", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.email.fill("siti");
    await form.password.focus();
    await form.email.focus();
    await form.email.fill("");
    await expect(form.email).toHaveAccessibleDescription("");

    await form.submit.click();
    await expect(form.email).toHaveAccessibleDescription("Tulis email kamu.");
    await expect(form.email).toHaveAttribute("aria-invalid", "true");
    await expect(form.email).toBeFocused();
    await expect(form.password).toHaveAccessibleDescription(
      "Tulis kata sandi kamu.",
    );
    await expect(form.password).toHaveAttribute("aria-invalid", "true");
    await checkPage();

    await form.email.fill(email);
    await expect(form.email).toHaveAccessibleDescription("");
    await expect(form.email).not.toHaveAttribute("aria-invalid", "true");
    await form.submit.click();
    await expect(form.password).toBeFocused();
    expect(api.requests("createSession")).toEqual([]);
  });

  test("refuses an email that is not complete", async ({ page, api }) => {
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.password.fill(password);
    const tooLong = `${"a".repeat(243)}@kopi.example`;
    for (const wrong of ["siti", "siti@warungsiti", "@kopi.example", tooLong]) {
      await form.email.fill(wrong);
      await form.password.press("Enter");
      await expect(form.email).toHaveAccessibleDescription(
        "Tulis email lengkap, misalnya nama@gmail.com.",
      );
      await expect(form.email).toBeFocused();
      // Without an error in between, the next value would pass unseen.
      await form.email.fill(email);
      await expect(form.email).toHaveAccessibleDescription("");
    }
    expect(api.requests("createSession")).toEqual([]);
  });

  test("speaks the error of a field that has the focus already", async ({
    page,
    checkPage,
  }) => {
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.email.fill("siti");
    await form.email.press("Enter");

    // A screen reader reads the description only when the focus arrives.
    await expect(
      page.getByRole("status").getByRole("img", {
        name: "Tulis email lengkap, misalnya nama@gmail.com.",
      }),
    ).toBeAttached();
    await expect(form.email).toBeFocused();
    await checkPage();
  });

  test("tells about a wrong email or password again after each try", async ({
    page,
    api,
    checkPage,
  }) => {
    const secondAnswer = held(fail(401, "E-110005"));
    api.answer("createSession", [fail(401, "E-110005"), secondAnswer]);
    await page.goto("/sign-in");
    const form = await fillAndSend(page);

    const banner = page.getByRole("alert");
    await expect(banner).toHaveText("Email atau kata sandi salah. Coba lagi.");
    await expect(form.email).toHaveValue(email);
    await expect(form.password).toHaveValue("");
    await expect(form.password).toBeFocused();
    await expect(form.password).toBeEditable();
    await expect(form.password).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Tulis kata sandi kamu.")).toHaveCount(0);
    await expect(form.submit).toBeEnabled();
    await checkPage();

    await form.password.fill(password);
    await form.password.press("Enter");
    await expect(form.spinner).toBeVisible();
    await expect(banner).toHaveCount(0);
    secondAnswer.release();
    await expect(banner).toHaveText("Email atau kata sandi salah. Coba lagi.");
    await expect(form.password).toBeFocused();
  });

  test("shows the wait after too many attempts until it is over", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.clock.install();
    api.answer("createSession", [
      fail(429, "E-100007", { retryAfterSeconds: 480 }),
    ]);
    await page.goto("/sign-in");
    const form = await fillAndSend(page);

    const banner = page.getByRole("alert");
    const text = "Terlalu banyak percobaan. Tunggu 8 menit.";
    await expect(banner).toHaveText(text);
    await expect(form.email).toHaveValue(email);
    await expect(form.password).toHaveValue("");
    await expect(form.password).toBeFocused();
    await expect(form.submit).toBeEnabled();
    await checkPage();

    await form.password.fill(password);
    await page.clock.fastForward("07:00");
    await expect(banner).toHaveText(text);
    await page.clock.fastForward("01:00");
    await expect(banner).toHaveCount(0);
    await expect(form.password).toHaveValue(password);
  });

  test("rounds the wait up to whole minutes, at least one", async ({
    page,
    api,
  }) => {
    api.answer("createSession", [
      fail(429, "E-100007", { retryAfterSeconds: 61 }),
      fail(429, "E-100007"),
    ]);
    await page.goto("/sign-in");
    await fillAndSend(page);
    const banner = page.getByRole("alert");
    await expect(banner).toHaveText(
      "Terlalu banyak percobaan. Tunggu 2 menit.",
    );
    await fillAndSend(page);
    await expect(banner).toHaveText(
      "Terlalu banyak percobaan. Tunggu 1 menit.",
    );
  });

  test("asks for a moment when the server is busy", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("createSession", [fail(429, "E-110009")]);
    await page.goto("/sign-in");
    const form = await fillAndSend(page);

    await expect(page.getByRole("alert")).toHaveText(
      "Server sedang sibuk. Coba lagi sebentar.",
    );
    await expect(form.email).toHaveValue(email);
    await expect(form.password).toHaveValue("");
    await expect(form.password).toBeFocused();
    await expect(form.submit).toBeEnabled();
    await checkPage();
  });

  const offline =
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.";
  const outage = "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.";
  const broken = "Halaman ini bermasalah. Muat ulang, lalu coba lagi.";
  for (const { name, answer, text } of [
    { name: "there is no connection", answer: noConnection, text: offline },
    {
      name: "Lumio is down",
      answer: fail(503, "E-100004"),
      text: outage,
    },
    { name: "a proxy has no answer", answer: proxyPage, text: outage },
    {
      name: "a proxy refuses the request",
      answer: { ...proxyPage, status: 413 },
      text: outage,
    },
    {
      name: "the answer cannot be read",
      answer: { ...proxyPage, status: 200 },
      text: outage,
    },
    {
      name: "the origin is refused",
      answer: fail(403, "E-110007"),
      text: broken,
    },
    {
      name: "the request is refused",
      answer: fail(400, "E-100005"),
      text: broken,
    },
    {
      name: "the answer has an unexpected code",
      answer: fail(404, "E-100002"),
      text: broken,
    },
  ]) {
    test(`keeps everything typed when ${name}`, async ({
      page,
      api,
      checkPage,
    }) => {
      api.answer("createSession", [answer]);
      await page.goto("/sign-in");
      const form = await fillAndSend(page);

      await expect(page.getByRole("alert")).toHaveText(text);
      await expect(form.email).toHaveValue(email);
      await expect(form.password).toHaveValue(password);
      await expect(form.password).toBeEditable();
      await expect(form.password).toBeFocused();
      await checkPage();
    });
  }

  for (const { name, answer, text } of [
    {
      name: "a wrong password",
      answer: fail(401, "E-110005"),
      text: "Email atau kata sandi salah. Coba lagi.",
    },
    { name: "an outage", answer: fail(503, "E-100004"), text: outage },
  ]) {
    test(`scrolls to the message about ${name} on a short screen`, async ({
      page,
      api,
    }) => {
      // A laptop of 1280 by 720 at 200 percent zoom, less the bars of its browser.
      await page.setViewportSize({ width: 640, height: 300 });
      api.answer("createSession", [answer]);
      await page.goto("/sign-in");
      const form = signInForm(page);
      await form.email.fill(email);
      await form.password.fill(password);
      const footer = page.getByText(/^© \d{4} Lumio$/);
      await footer.scrollIntoViewIfNeeded();
      await form.submit.click();

      const banner = page.getByRole("alert");
      await expect(banner).toHaveText(text);
      await expect(banner).toBeInViewport({ ratio: 1 });
      await expect(form.password).toBeInViewport({ ratio: 1 });
    });
  }

  test("gives up after 30 seconds and signs in at the next try", async ({
    page,
    api,
  }) => {
    await page.clock.install();
    api.answer("createSession", [held(ok(session())), ok(session())]);
    await page.goto("/sign-in");
    const form = await fillAndSend(page);
    await expect(form.spinner).toBeVisible();

    await page.clock.fastForward("00:30");
    await expect(page.getByRole("alert")).toHaveText(offline);

    api.answer("getSession", ok(session()));
    // Not press() of the field, which fails when the page is gone by then.
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/");
  });

  test("goes straight to the app when already signed in", async ({
    page,
    api,
  }) => {
    api.answer("getSession", ok(session()));
    await page.goto("/");
    await expectSignedIn(page);
    const entries = await page.evaluate(() => history.length);

    await page.goto("/sign-in");
    await expectSignedIn(page);
    await expect(page).toHaveURL("/");
    // One more for the visit itself: the app replaces it and adds none.
    expect(await page.evaluate(() => history.length)).toBe(entries + 1);
  });

  test("works before the session check is answered", async ({ page, api }) => {
    api.answer("getSession", held(fail(401, "E-110006")));
    api.answer("createSession", [ok(session())]);
    await page.goto("/sign-in");
    const form = signInForm(page);
    await form.email.fill(email);
    await form.password.fill(password);
    await expect
      .poll(() => api.requests("getSession").length)
      .toBeGreaterThan(0);
    api.answer("getSession", ok(session()));
    await page.keyboard.press("Enter");

    await expectSignedIn(page);
  });

  test("opens the app after leaving and coming back while signing in", async ({
    page,
    api,
  }) => {
    const answer = held(ok(session()));
    api.answer("createSession", [answer]);
    await page.goto("/forgot-password");
    await page.getByRole("link", { name: "Kembali ke halaman masuk" }).click();
    // Both pages have a field for the email.
    await expect(
      page.getByRole("heading", { name: "Masuk ke Lumio" }),
    ).toBeVisible();
    const form = await fillAndSend(page);
    await expect(form.spinner).toBeVisible();
    await page.goBack();
    await expect(
      page.getByRole("heading", { name: "Lupa kata sandi?" }),
    ).toBeVisible();
    await page.goForward();
    await expect(form.email).toHaveValue("");

    api.answer("getSession", ok(session()));
    answer.release();
    await expectSignedIn(page);
    await expect(page).toHaveURL("/");
  });

  test("says nothing about a failed session check", async ({ page, api }) => {
    api.answer("getSession", fail(503, "E-100004"));
    await page.goto("/sign-in");
    await expect
      .poll(() => api.requests("getSession").length)
      .toBeGreaterThan(0);

    const form = signInForm(page);
    await form.email.fill(email);
    await expect(form.email).toHaveValue(email);
    await expect(form.submit).toBeEnabled();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page).toHaveURL("/sign-in");
  });
});
