import { expect, type Page, test } from "@playwright/test";
import {
  createOwner,
  expectSignedIn,
  invitationLink,
  inviteManager,
  signIn,
  uniqueEmail,
} from "./stack.ts";

const password = "teh-tarik-9-cangkir-sore";

// Returns the headers of the request.
async function accept(page: Page) {
  await page
    .getByRole("textbox", { name: "Kata sandi", exact: true })
    .fill(password);
  await page.getByRole("textbox", { name: "Ulangi kata sandi" }).fill(password);
  const sent = page.waitForRequest("**/api/invitations/accept");
  await page.getByRole("button", { name: "Terima undangan" }).click();
  return (await sent).headers();
}

const expectAccepted = (page: Page) =>
  expect(page.getByRole("alert")).toHaveText("Akun siap. Silakan masuk.");

test("an invited manager accepts with the mailed link, once, and signs in", async ({
  page,
  request,
}) => {
  await request.post("/api/auth/sign-in/email", {
    data: await createOwner(request),
  });
  const email = uniqueEmail("sari");
  await inviteManager(request, email);
  const link = await invitationLink(email);

  await page.goto(link);
  await accept(page);
  await expectAccepted(page);
  await signIn(page, { email, password });
  await expectSignedIn(page, "Sari Uji");
  await expect(page.getByText("Manager")).toBeVisible();

  await page.goto(link);
  await accept(page);
  await expect(
    page.getByRole("heading", { name: "Undangan sudah tidak berlaku" }),
  ).toBeVisible();
});

test("an invitation works in a browser where the owner is still signed in", async ({
  page,
  context,
  request,
}) => {
  const owner = await createOwner(request);
  await page.goto("/sign-in");
  await signIn(page, owner);
  await expectSignedIn(page, owner.email);
  const first = uniqueEmail("sari");
  const second = uniqueEmail("dewi");
  await inviteManager(page.request, first);
  await inviteManager(page.request, second);

  // The app in a new tab has not read the session of the owner, so it sends no token.
  const newTab = await context.newPage();
  await newTab.goto(await invitationLink(first));
  expect(await accept(newTab)).not.toHaveProperty("x-csrf-token");
  await expectAccepted(newTab);

  // Without a page load this app still knows the session and sends the token of the owner.
  const link = await invitationLink(second);
  await page.evaluate((url) => history.pushState(null, "", url), link);
  expect(await accept(page)).toHaveProperty("x-csrf-token");
  await expectAccepted(page);
  await signIn(page, { email: second, password });
  await expectSignedIn(page, "Sari Uji");
  await page.reload();
  await expectSignedIn(page, "Sari Uji");
});
