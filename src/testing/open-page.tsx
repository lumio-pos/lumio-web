import { http } from "msw";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { allPermissions } from "./permissions.ts";
import { renderApp } from "./render-app.tsx";
import { session } from "./session.ts";

/** Opens a page for a person with every permission, or as the changes say. */
export function openPage(url: string, user: Partial<Session> = {}) {
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, ...user })),
    ),
  );
  return renderApp(url);
}
