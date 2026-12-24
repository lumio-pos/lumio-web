import { expect, type Page, test } from "@playwright/test";
import { expectSignedIn, signUpCode, uniqueEmail } from "./stack.ts";

const codeField = (page: Page) => page.getByRole("textbox", { name: /kode/i });

// Returns the content of the code page without the address and the countdown.
async function askForCode(page: Page, email: string) {
  // Loads the page, because an open app does not ask twice for an address within 2 minutes.
  await page.goto("/sign-up");
  await page.getByRole("textbox", { name: "Nama usaha" }).fill("Warung Uji");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page
    .getByRole("textbox", { name: "Kata sandi" })
    .fill("kopi-susu-7-gelas-pagi");
  await page.getByRole("button", { name: "Kirim kode" }).click();
  await expect(codeField(page)).toBeFocused();
  const content = await page.getByRole("main").ariaSnapshot();
  return content.replace(email, "").replace(/\d:\d\d/, "");
}

test("the mailed code makes the account, its owner makes the first outlet, and the address then gets the same page as before", async ({
  page,
}) => {
  const email = uniqueEmail("rina");
  const createAccount = page.getByRole("button", { name: "Buat akun" });
  const pageOfNewAddress = await askForCode(page, email);

  const code = await signUpCode(email);
  await codeField(page).fill(code === "123456" ? "654321" : "123456");
  await createAccount.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Kode salah atau sudah tidak berlaku.",
  );
  await codeField(page).fill(code);
  await createAccount.click();

  await page
    .getByRole("textbox", { name: "Nama outlet" })
    .fill("Warung Uji · Kemang");
  await page.getByRole("button", { name: "Buat outlet" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /^Selamat / }),
  ).toBeVisible();
  await expectSignedIn(page, email);
  await expect(page.getByText("Owner")).toBeVisible();

  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(
    page.getByRole("heading", { name: "Masuk ke Lumio" }),
  ).toBeVisible();
  expect(await askForCode(page, email)).toBe(pageOfNewAddress);
});
