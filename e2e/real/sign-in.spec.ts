import { expect, type Request, test } from "@playwright/test";
import { createOwner, expectSignedIn, signIn, uniqueEmail } from "./stack.ts";

test("a wrong password, an unknown email and a locked account get the same message", async ({
  page,
  request,
}) => {
  const owner = await createOwner(request);
  const expectRefusal = async (email: string, password: string) => {
    // A fresh page, so that the message is never the one of the try before.
    await page.goto("/sign-in");
    await signIn(page, { email, password });
    await expect(page.getByRole("alert")).toHaveText(
      "Email atau kata sandi salah. Coba lagi.",
    );
  };

  await expectRefusal(uniqueEmail("unknown"), owner.password);
  for (let attempt = 1; attempt <= 5; attempt++)
    await expectRefusal(owner.email, "bukan-kata-sandi-ini");
  // Five wrong passwords lock the account, so now the right one is refused too.
  await expectRefusal(owner.email, owner.password);
});

test("a person stays signed in over a reload, until they sign out", async ({
  page,
  context,
  request,
}) => {
  const owner = await createOwner(request);
  const signInPage = page.getByRole("heading", { name: "Masuk ke Lumio" });
  await page.goto("/sign-in");
  await signIn(page, owner);
  await expectSignedIn(page, owner.email);

  const writes: Request[] = [];
  page.on("request", (sent) => {
    if (sent.method() !== "GET") writes.push(sent);
  });
  await page.reload();
  await expectSignedIn(page, owner.email);
  expect(await context.cookies()).toMatchObject([
    { name: "__Host-lumio_session" },
  ]);

  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(signInPage).toBeVisible();
  expect(await context.cookies()).toEqual([]);
  // The start page asks the API for the session before it shows anything.
  await page.goto("/");
  await expect(signInPage).toBeVisible();
  expect(
    writes.map((sent) => [
      new URL(sent.url()).pathname,
      sent.headers()["x-csrf-token"],
    ]),
  ).toEqual([["/api/auth/sign-out", expect.stringMatching(/^[0-9a-f]{64}$/)]]);
});
