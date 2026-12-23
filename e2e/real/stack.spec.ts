import { expect, type Page, test } from "@playwright/test";
import {
  createOwner,
  invitationLink,
  inviteManager,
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

test("an invited manager accepts and signs in", async ({ page, request }) => {
  const { email: owner, password } = await createOwner(request);
  await page.goto("/");
  await signIn(page, owner, password);
  const manager = uniqueEmail("manager");
  await inviteManager(page.request, manager);
  await signOut(page);

  const link = await invitationLink(manager);
  await page.goto(link);
  const accepted = await call(page, "/invitations/accept", {
    token: new URL(link).hash.replace("#token=", ""),
    password,
  });
  expect(accepted.status).toBe(200);
  await signIn(page, manager, password);
});
