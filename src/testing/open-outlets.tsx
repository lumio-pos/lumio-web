import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  LegalEntity,
  Outlet,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { now } from "./now.ts";
import { nusantara, outletsAsListed, senjaBali } from "./outlets.ts";
import { renderApp } from "./render-app.tsx";
import { session } from "./session.ts";

type Outlets = {
  url?: string;
  outlets?: Outlet[];
  legalEntities?: LegalEntity[];
  user?: Partial<Session>;
};

/** Opens the page Outlet as the design draws it, with the changes of the test. */
export function openOutlets({
  url = "/outlets",
  outlets = outletsAsListed,
  legalEntities = [senjaBali, nusantara],
  user,
}: Outlets = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now });
  /** The address of each request. */
  const asked: string[] = [];
  apiServer.events.on("request:start", ({ request }) => {
    const { pathname, search } = new URL(request.url);
    asked.push(`${request.method} ${pathname}${search}`);
  });
  onTestFinished(() => {
    vi.useRealTimers();
    apiServer.events.removeAllListeners();
  });
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          permissions: ["outlets.view", "outlets.manage"],
          outletIds: outlets.map(({ id }) => id),
          ...user,
        }),
      ),
    ),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/legal-entities", () =>
      ok(legalEntities, { total: legalEntities.length }),
    ),
  );
  return { ...renderApp(url), asked };
}
