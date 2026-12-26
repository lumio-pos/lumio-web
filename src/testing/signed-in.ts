import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect } from "vitest";
import { getSession } from "../lib/api/generated/endpoints.ts";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import type { renderApp } from "./render-app.tsx";

type App = Pick<ReturnType<typeof renderApp>, "user" | "router">;

/** What every page behind sign-in shows, and no other page. */
export function findShell() {
  return screen.findByRole("navigation", { name: "Menu utama" });
}

export function answerSession(answer: () => Response) {
  apiServer.use(http.get("/api/auth/get-session", answer));
}

/** Lets a request find out that the session is over. */
export async function endSession() {
  answerSession(() => fail(401, "E-110006"));
  await expect(getSession()).rejects.toThrow();
  await findSignInPage();
}

export async function signOut({ user }: App, answer = () => ok(null)) {
  apiServer.use(http.post("/api/auth/sign-out", answer));
  answerSession(() => fail(401, "E-110006"));
  await user.click(screen.getByRole("button", { name: "Keluar" }));
  await findSignInPage();
}

/** Signs in and resolves to the address that the app has opened then. */
export async function signIn({ user, router }: App, person: Session) {
  apiServer.use(http.post("/api/auth/sign-in/email", () => ok(person)));
  const email = screen.getByRole("textbox", { name: "Email" });
  await user.clear(email);
  await user.click(email);
  await user.paste(person.email);
  await user.click(screen.getByLabelText("Kata sandi"));
  await user.paste("kopi-tubruk-pagi");
  answerSession(() => ok(person));
  await user.keyboard("{Enter}");
  await findShell();
  await waitFor(() => expect(router.state.status).toBe("idle"));
  return router.state.location.href;
}

function findSignInPage() {
  return screen.findByRole("heading", { name: "Masuk ke Lumio" });
}
