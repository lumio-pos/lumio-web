import type { Page } from "@playwright/test";
import { session } from "../../src/testing/session.ts";
import { fail, held, noConnection, ok } from "./answers.ts";
import { expect, expectSignedIn, keptInBrowser, test } from "./test.ts";

const email = "budi@kopi.example";
const staffName = "Budi Santoso";
const signedOut = fail(401, "E-110006");
const live = ok(session({ email, staffName }));

// A headless browser never hides a tab, so the event of a real return is sent
// by hand, again as long as an older check still runs and swallows it.
async function comeBackToTab(page: Page, sessionChecks: () => unknown[]) {
  const before = sessionChecks().length;
  await expect
    .poll(async () => {
      await page.evaluate(() =>
        document.dispatchEvent(
          new Event("visibilitychange", { bubbles: true }),
        ),
      );
      return sessionChecks().length;
    })
    .toBeGreaterThan(before);
}

async function expectFreshSignIn(page: Page) {
  await expect(page).toHaveURL("/sign-in");
  await expect(
    page.getByRole("heading", { name: "Masuk ke Lumio" }),
  ).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue("");
  await expect(page.getByRole("alert")).toHaveCount(0);
}

test.describe("Start page", () => {
  test("shows who is signed in and keeps nothing in the browser", async ({
    page,
    api,
    checkPage,
  }) => {
    const current = session({
      email,
      staffName,
      role: { ...session().role, name: "Manajer Toko" },
    });
    api.answer("getSession", ok(current));
    await page.goto("/");

    await expectSignedIn(page);
    await expect(page).toHaveTitle("Beranda · Lumio");
    await expect(page.getByText(staffName)).toBeVisible();
    await expect(page.getByText("Manajer Toko")).toBeVisible();
    await expect(page.getByRole("button", { name: "Keluar" })).toBeEnabled();
    await checkPage();

    const kept = await keptInBrowser(page);
    expect(kept).not.toContain(email);
    expect(kept).not.toContain(staffName);
    expect(kept).not.toContain(current.csrfToken);
  });

  test("shows a spinner while the first session check takes long", async ({
    page,
    api,
    checkPage,
  }) => {
    const check = held(live);
    api.answer("getSession", check);
    await page.goto("/");

    await expect(
      page.getByLabel("Memuat").or(page.getByText("Memuat")).first(),
    ).toBeVisible();
    await checkPage();
    check.release();
    await expectSignedIn(page);
  });

  for (const { name, answer, text } of [
    {
      name: "without a connection",
      answer: noConnection,
      text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    },
    {
      name: "while Lumio is down",
      answer: fail(503, "E-100004"),
      text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
    },
  ]) {
    test(`offers another try ${name}`, async ({ page, api, checkPage }) => {
      api.answer("getSession", answer);
      await page.goto("/");

      await expect(page.getByRole("alert")).toHaveText(text);
      await expect(page).toHaveURL("/");
      const heading = page.getByRole("heading", {
        name: "Lumio belum bisa dibuka",
      });
      await expect(heading).toBeFocused();
      await checkPage();

      const secondCheck = held(answer);
      api.answer("getSession", secondCheck);
      const retry = page.getByRole("button", { name: "Coba lagi" });
      await retry.focus();
      await page.keyboard.press("Enter");
      await expect(retry).toHaveCount(0);
      secondCheck.release();
      await expect(heading).toBeFocused();

      api.answer("getSession", live);
      await retry.focus();
      await page.keyboard.press("Enter");
      await expectSignedIn(page);
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }
});

test.describe("Session", () => {
  test("opens the sign-in page without a notice on a first visit", async ({
    page,
  }) => {
    await page.goto("/");
    await expectFreshSignIn(page);
  });

  test("survives a reload", async ({ page, api }) => {
    api.answer("getSession", live);
    await page.goto("/");
    await expectSignedIn(page);

    await page.reload();
    await expectSignedIn(page, staffName);
  });

  test("gives no notice when it ended before a reload", async ({
    page,
    api,
  }) => {
    api.answer("getSession", live);
    await page.goto("/");
    await expectSignedIn(page);

    api.answer("getSession", signedOut);
    await page.reload();
    await expectFreshSignIn(page);
  });

  test("shows a changed role after coming back to the tab", async ({
    page,
    api,
  }) => {
    api.answer("getSession", live);
    await page.goto("/");
    await expect(page.getByText("Owner")).toBeVisible();

    const role = { ...session().role, name: "Kasir Senior" };
    api.answer("getSession", ok(session({ email, role })));
    await comeBackToTab(page, () => api.requests("getSession"));
    await expect(page.getByText("Kasir Senior")).toBeVisible();
  });

  test("asks to sign in again when it ended while the tab was away", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("getSession", live);
    await page.goto("/");
    await expectSignedIn(page);
    const entries = await page.evaluate(() => history.length);

    api.answer("getSession", signedOut);
    await comeBackToTab(page, () => api.requests("getSession"));
    const notice = "Sesi berakhir. Silakan masuk lagi.";
    const banner = page.getByRole("alert");
    await expect(banner).toHaveText(notice);
    await expect(page).toHaveURL("/sign-in");
    await expect(page).toHaveTitle("Masuk · Lumio");
    await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(
      email,
    );
    const password = page.getByRole("textbox", { name: "Kata sandi" });
    await expect(password).toHaveValue("");
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(notice);
    await checkPage();
    expect(await page.evaluate(() => history.length)).toBe(entries);
    expect(await keptInBrowser(page)).not.toContain(email);

    await page.reload();
    await expectFreshSignIn(page);
  });

  const lastPage = `/?outletId=${session().outletIds[0]}`;
  for (const { name, accountId, address } of [
    {
      name: "the same account starts at the last page",
      accountId: session().accountId,
      address: lastPage,
    },
    {
      name: "another account starts at Beranda",
      accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
      address: "/",
    },
  ]) {
    test(`after it ended, ${name}`, async ({ page, api }) => {
      api.answer("getSession", live);
      await page.goto(lastPage);
      await expectSignedIn(page);
      api.answer("getSession", signedOut);
      await comeBackToTab(page, () => api.requests("getSession"));
      const password = page.getByRole("textbox", { name: "Kata sandi" });
      await password.fill("kopi-tubruk-pagi");
      await expect(page).toHaveURL("/sign-in");
      const entries = await page.evaluate(() => history.length);

      const next = ok(session({ accountId, email, staffName }));
      api.answer("createSession", [next]);
      api.answer("getSession", next);
      await page.keyboard.press("Enter");

      await expectSignedIn(page, staffName);
      await expect(page).toHaveURL(address);
      expect(await page.evaluate(() => history.length)).toBe(entries);
    });
  }

  // Phones on their side.
  for (const viewport of [
    { width: 667, height: 375 },
    { width: 640, height: 300 },
    { width: 568, height: 320 },
  ]) {
    test(`shows the ended-session notice and the password on a screen ${viewport.height} high`, async ({
      page,
      api,
    }) => {
      await page.setViewportSize(viewport);
      api.answer("getSession", live);
      await page.goto("/");
      await expectSignedIn(page);
      // A session ends long after the fonts are there. One that comes later
      // moves the page by a pixel after it has scrolled to the field.
      await page.evaluate(async () => {
        await Promise.all([...document.fonts].map((font) => font.load()));
      });
      api.answer("getSession", signedOut);
      await comeBackToTab(page, () => api.requests("getSession"));

      const password = page.getByRole("textbox", { name: "Kata sandi" });
      await expect(password).toBeFocused();
      await expect(password).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
    });
  }

  test("shows the ended-session notice once, not after the next sign-out", async ({
    page,
    api,
  }) => {
    api.answer("getSession", live);
    await page.goto("/");
    await expectSignedIn(page);
    api.answer("getSession", signedOut);
    await comeBackToTab(page, () => api.requests("getSession"));

    const banner = page.getByRole("alert");
    await expect(banner).toHaveText("Sesi berakhir. Silakan masuk lagi.");
    api.answer("createSession", [fail(401, "E-110005"), live]);
    const password = page.getByRole("textbox", { name: "Kata sandi" });
    await password.fill("salah-sekali");
    await password.press("Enter");
    await expect(banner).toHaveText("Email atau kata sandi salah. Coba lagi.");

    api.answer("getSession", live);
    await password.fill("kopi-tubruk-pagi");
    await page.keyboard.press("Enter");
    await expectSignedIn(page);

    const signOut = held(ok(null));
    api.answer("deleteSession", [signOut]);
    await page.getByRole("button", { name: "Keluar" }).click();
    api.answer("getSession", signedOut);
    signOut.release();
    await expectFreshSignIn(page);
  });

  test("goes on after coming back to the tab without a connection", async ({
    page,
    api,
  }) => {
    api.answer("getSession", live);
    await page.goto("/");
    await expectSignedIn(page);

    api.answer("getSession", noConnection);
    await comeBackToTab(page, () => api.requests("getSession"));
    await expect(page).toHaveURL("/");

    // The changed role shows that the app is done with the failed check.
    const role = { ...session().role, name: "Kasir Senior" };
    api.answer("getSession", ok(session({ email, role })));
    await comeBackToTab(page, () => api.requests("getSession"));
    await expect(page.getByText("Kasir Senior")).toBeVisible();
    await expectSignedIn(page);
    await expect(page).toHaveURL("/");
  });
});

test.describe("Sign out", () => {
  for (const { name, answer } of [
    { name: "ends the session", answer: ok(null) },
    { name: "works when the session is already over", answer: signedOut },
  ]) {
    test(`${name} and opens the sign-in page without a notice`, async ({
      page,
      api,
    }) => {
      const csrfToken = "b".repeat(64);
      const signOutAnswer = held<(typeof answer)["body"]>(answer);
      api.answer("getSession", ok(session({ email, csrfToken })));
      api.answer("deleteSession", [signOutAnswer]);
      await page.goto("/");
      const signOut = page.getByRole("button", { name: "Keluar" });
      await signOut.press("Enter");
      await expect
        .poll(() => api.requests("deleteSession"))
        .toMatchObject([{ headers: { "x-csrf-token": csrfToken } }]);
      await signOut.press("Enter");
      api.answer("getSession", signedOut);
      signOutAnswer.release();

      await expectFreshSignIn(page);
      expect(api.requests("deleteSession")).toHaveLength(1);

      await page.goto("/");
      await expectFreshSignIn(page);
    });
  }

  for (const { name, answer, text } of [
    {
      name: "there is no connection",
      answer: noConnection,
      text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    },
    {
      name: "Lumio is down",
      answer: fail(503, "E-100004"),
      text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
    },
    {
      name: "the request is refused",
      answer: fail(403, "E-110007"),
      text: "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
    },
  ]) {
    test(`stays signed in when ${name}`, async ({ page, api, checkPage }) => {
      api.answer("getSession", live);
      api.answer("deleteSession", [answer]);
      await page.goto("/");
      const signOut = page.getByRole("button", { name: "Keluar" });
      await signOut.press("Enter");

      await expect(page.getByRole("alert")).toHaveText(text);
      await expect(page).toHaveURL("/");
      await expectSignedIn(page);
      await expect(signOut).toBeEnabled();
      await expect(signOut).toBeFocused();
      await checkPage();
    });
  }

  test("lets the next person in, untouched by a late answer to the last one", async ({
    page,
    api,
  }) => {
    api.answer("getSession", ok(session({ csrfToken: "a".repeat(64) })));
    api.answer("deleteSession", [ok(null), ok(null)]);
    await page.goto("/");
    await expectSignedIn(page);

    const late = held(signedOut);
    api.answer("getSession", late);
    await comeBackToTab(page, () => api.requests("getSession"));
    api.answer("getSession", signedOut);
    const signOut = page.getByRole("button", { name: "Keluar" });
    await signOut.click();
    await expectFreshSignIn(page);

    const next = ok(session({ email, staffName, csrfToken: "b".repeat(64) }));
    api.answer("createSession", [next]);
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    const password = page.getByRole("textbox", { name: "Kata sandi" });
    await password.fill("kopi-tubruk-pagi");
    api.answer("getSession", next);
    await page.keyboard.press("Enter");
    await expect(page.getByText(staffName)).toBeVisible();

    late.release();
    // A round trip after the late answer: by then the app has dealt with it.
    const role = { ...session().role, name: "Kasir Senior" };
    api.answer("getSession", ok(session({ ...next.body.result, role })));
    await comeBackToTab(page, () => api.requests("getSession"));
    await expect(page.getByText("Kasir Senior")).toBeVisible();
    await expect(page).toHaveURL("/");

    api.answer("getSession", signedOut);
    await signOut.click();
    await expect
      .poll(() => api.requests("deleteSession"))
      .toMatchObject([
        { headers: { "x-csrf-token": "a".repeat(64) } },
        { headers: { "x-csrf-token": "b".repeat(64) } },
      ]);
    await expectFreshSignIn(page);
  });

  test("asks for the session once more, not twice", async ({ page, api }) => {
    api.answer("getSession", live);
    api.answer("deleteSession", [ok(null)]);
    await page.goto("/");
    await expectSignedIn(page);
    const check = held(signedOut);
    api.answer("getSession", check);

    await page.getByRole("button", { name: "Keluar" }).click();
    await expectFreshSignIn(page);
    check.release();

    expect(api.requests("getSession")).toHaveLength(2);
  });
});
