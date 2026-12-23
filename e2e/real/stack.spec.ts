import { expect, type Page, test } from "@playwright/test";
import {
  invitationLink,
  inviteManager,
  resetLink,
  signUpCode,
  uniqueEmail,
} from "./stack.ts";

type Answer = {
  status: number;
  result: { email: string; csrfToken: string } | null;
};

// Sends the request from the page, so the browser itself keeps the cookie and adds Origin.
const call = (page: Page, path: string, body?: object, csrfToken = "") =>
  page.evaluate(
    async ([path, body, csrfToken]): Promise<Answer> => {
      const response = await fetch(`/api${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body,
      });
      const { result } = (await response.json()) as Pick<Answer, "result">;
      return { status: response.status, result };
    },
    [path, body && JSON.stringify(body), csrfToken] as const,
  );

async function signIn(page: Page, email: string, password: string) {
  const answer = await call(page, "/auth/sign-in/email", { email, password });
  expect(answer.status).toBe(200);
  const session = await call(page, "/auth/get-session");
  expect(session).toMatchObject({ status: 200, result: { email } });
}

async function signOut(page: Page) {
  const session = await call(page, "/auth/get-session");
  const answer = await call(
    page,
    "/auth/sign-out",
    {},
    session.result?.csrfToken,
  );
  expect(answer.status).toBe(200);
  expect((await call(page, "/auth/get-session")).status).toBe(401);
}

async function openLink(page: Page, link: string) {
  await page.goto(link);
  return new URL(link).hash.replace("#token=", "");
}

test("the page reaches the released API and the mails", async ({ page }) => {
  const owner = uniqueEmail("owner");
  const firstPassword = "kopi-susu-7-gelas-pagi";
  const newPassword = "teh-tarik-9-cangkir-sore";

  await test.step("sign up with the mailed code, sign in and out", async () => {
    await page.goto("/");
    const signUp = await call(page, "/auth/sign-up/email", { email: owner });
    expect(signUp.status).toBe(200);
    const verified = await call(page, "/auth/verify-email", {
      email: owner,
      code: await signUpCode(owner),
      password: firstPassword,
      businessName: "Warung Uji",
    });
    expect(verified.status).toBe(200);
    await signIn(page, owner, firstPassword);
    await signOut(page);
  });

  await test.step("a reset link works once", async () => {
    const asked = await call(page, "/auth/request-password-reset", {
      email: owner,
    });
    expect(asked.status).toBe(200);
    const token = await openLink(page, await resetLink(owner));
    const reset = () =>
      call(page, "/auth/reset-password", { token, password: newPassword });
    expect((await reset()).status).toBe(200);
    expect((await reset()).status).toBe(400);
    await signIn(page, owner, newPassword);
  });

  await test.step("an invited manager accepts and signs in", async () => {
    const manager = uniqueEmail("manager");
    await inviteManager(page.request, manager);
    await signOut(page);
    const token = await openLink(page, await invitationLink(manager));
    const accepted = await call(page, "/invitations/accept", {
      token,
      password: firstPassword,
    });
    expect(accepted.status).toBe(200);
    await signIn(page, manager, firstPassword);
  });
});
