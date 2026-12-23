import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import {
  type APIRequestContext,
  type APIResponse,
  expect,
} from "@playwright/test";

// The API accepts writes from this exact origin only, and compose.yaml gives it the same value.
export const webOrigin = "https://localhost:5180";
export const apiUrl = "http://127.0.0.1:18080";
export const mailUrl = "http://127.0.0.1:18025";

type Mail = { to: string[]; text: string };

export const uniqueEmail = (name: string) =>
  `${name}-${randomUUID().slice(0, 8)}@lumio.test`;

// The API sends a mail after it has answered, so the test waits for it.
async function readMail(email: string, pattern: RegExp) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const response = await fetch(mailUrl);
    const mails = (await response.json()) as Mail[];
    const match = mails
      .findLast(({ to, text }) => to.includes(email) && pattern.test(text))
      ?.text.match(pattern);
    if (match) return match[0];
    await setTimeout(50);
  }
  throw new Error(`No mail to ${email} with ${pattern} within 10 s`);
}

export const signUpCode = (email: string) => readMail(email, /\b\d{6}\b/);

export const resetLink = (email: string) =>
  readMail(email, /https:\/\/\S+\/reset-password#token=\S+/);

export const invitationLink = (email: string) =>
  readMail(email, /https:\/\/\S+\/accept-invitation#token=\S+/);

async function resultOf<Result>(response: APIResponse) {
  await expect(response).toBeOK();
  return ((await response.json()) as { result: Result }).result;
}

// Invites a new manager as the owner who is signed in on the page. Pass `page.request`, which
// shares the session cookie with the page.
export async function inviteManager(request: APIRequestContext, email: string) {
  const { csrfToken } = await resultOf<{ csrfToken: string }>(
    await request.get("/api/auth/get-session"),
  );
  const roles = await resultOf<{ id: string; name: string }[]>(
    await request.get("/api/roles"),
  );
  const post = async (path: string, data: object) =>
    resultOf(
      await request.post(path, {
        headers: { "x-csrf-token": csrfToken },
        data,
      }),
    );
  const staffId = randomUUID();
  await post("/api/staff", {
    id: staffId,
    name: "Sari Uji",
    roleId: roles.find(({ name }) => name === "Manager")?.id,
    hasAllOutlets: true,
    outletIds: [],
  });
  await post("/api/invitations", { id: randomUUID(), staffId, email });
}
