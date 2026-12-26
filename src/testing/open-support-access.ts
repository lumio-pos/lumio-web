import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  Outlet,
  Session,
  SupportAccessEvent,
  SupportAccessRequest,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { kemang } from "./outlets.ts";
import {
  endedByShop,
  listRequests,
  listSupportEvents,
  supportEvents,
  supportNow,
} from "./support-access.ts";

export const supportAddress = "/settings/support-access";

export function answerRequests(requests: SupportAccessRequest[]) {
  apiServer.use(
    http.get("/api/support-access-requests", ({ request }) => {
      const { result, meta } = listRequests(requests, new URL(request.url));
      return ok(result, meta);
    }),
  );
}

type SupportAccess = Partial<Session> & {
  url?: string;
  /** The newest first. */
  requests?: SupportAccessRequest[];
  events?: SupportAccessEvent[];
  outlets?: Outlet[];
  time?: string;
};

/** Opens the page as the design draws it, with the changes of the test. */
export function openSupportAccess({
  url = supportAddress,
  requests = [endedByShop],
  events = supportEvents,
  outlets = [kemang],
  time = supportNow,
  ...user
}: SupportAccess = {}) {
  vi.stubEnv("TZ", "Asia/Jakarta");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(time) });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  answerRequests(requests);
  apiServer.use(
    http.get("/api/support-access-events", ({ request }) => {
      const { result, meta } = listSupportEvents(events, new URL(request.url));
      return ok(result, meta);
    }),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
  );
  return openPage(url, user);
}
