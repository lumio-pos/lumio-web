import { expect, type Page, test } from "@playwright/test";
import {
  createOwner,
  expectSignedIn,
  resetLink,
  signIn,
  uniqueEmail,
} from "./stack.ts";

// Returns the content of the next page without the address and the countdown.
async function askForLink(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Lupa kata sandi?" }).click();
  // The sign-in page has a field with this name too.
  await expect(
    page.getByRole("heading", { name: "Lupa kata sandi?" }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Kirim link" }).click();
  await expect(
    page.getByRole("heading", { name: "Cek email kamu" }),
  ).toBeVisible();
  const content = await page.getByRole("main").ariaSnapshot();
  return content.replace(email, "").replace(/\d:\d\d/, "");
}

async function savePassword(page: Page, password: string) {
  await page.getByRole("textbox", { name: "Kata sandi baru" }).fill(password);
  await page.getByRole("textbox", { name: "Ulangi kata sandi" }).fill(password);
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
}

test("the mailed link sets a new password once and signs out another browser", async ({
  page,
  browser,
  request,
}) => {
  const owner = await createOwner(request);
  const changed = { ...owner, password: "teh-tarik-9-cangkir-sore" };
  await askForLink(page, owner.email);
  const link = await resetLink(owner.email);

  const otherBrowser = await browser.newContext();
  const otherPage = await otherBrowser.newPage();
  await otherPage.goto("/sign-in");
  await signIn(otherPage, owner);
  await expectSignedIn(otherPage, owner.email);
  // Shows that the session lives until the reset, and not only in the memory of the app.
  await otherPage.reload();
  await expectSignedIn(otherPage, owner.email);

  await page.goto(link);
  await savePassword(page, changed.password);
  await expect(page.getByRole("alert")).toHaveText(
    "Kata sandi baru tersimpan. Silakan masuk.",
  );

  // A headless browser never hides a tab, so the event of a return to it is sent by hand.
  await otherPage.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
  await expect(otherPage.getByRole("alert")).toHaveText(
    "Sesi berakhir. Silakan masuk lagi.",
  );
  // The cookie of the ended session is still there and must not get in the way.
  await signIn(otherPage, changed);
  await expectSignedIn(otherPage, owner.email);
  await otherBrowser.close();

  await signIn(page, owner);
  await expect(page.getByRole("alert")).toHaveText(
    "Email atau kata sandi salah. Coba lagi.",
  );
  await signIn(page, changed);
  await expectSignedIn(page, owner.email);

  await page.goto(link);
  await savePassword(page, "es-jeruk-3-gelas-malam");
  await expect(
    page.getByRole("heading", { name: "Link sudah tidak berlaku" }),
  ).toBeVisible();
});

test("an unknown address gets the same page as a known one", async ({
  page,
  request,
}) => {
  const owner = await createOwner(request);
  const pageOfUnknown = await askForLink(page, uniqueEmail("unknown"));
  expect(await askForLink(page, owner.email)).toBe(pageOfUnknown);
});
