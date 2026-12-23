import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  Invoice,
  Session,
  Subscription,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { invoices as history, planPrice, subscriptions } from "./billing.ts";
import { now } from "./now.ts";
import { openPage } from "./open-page.tsx";

type Billing = {
  url?: string;
  subscription?: Subscription;
  invoices?: Invoice[];
  user?: Partial<Session>;
  /** Of the browser. */
  time?: string;
  /** Of the browser. */
  timeZone?: string;
};

/** Opens the page Langganan as the design draws it, with the changes of the test. */
export function openBilling({
  url = "/billing",
  subscription = subscriptions.active,
  invoices = history,
  user,
  time = now.toISOString(),
  timeZone = "Asia/Jakarta",
}: Billing = {}) {
  vi.stubEnv("TZ", timeZone);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(time) });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  apiServer.use(
    http.get("/api/subscription", () => ok(subscription)),
    http.get("/api/billing/plan", () => ok(planPrice)),
    http.get("/api/invoices", () => ok(invoices, { total: invoices.length })),
  );
  return openPage(url, user);
}
