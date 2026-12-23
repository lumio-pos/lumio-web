import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, vi } from "vitest";
import type {
  Outlet,
  SalesSummaryReport,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { closedShifts, devices, itemsOfToday, stockAlerts } from "./home.ts";
import { bintaro, denpasar, kemang, sudirman } from "./outlets.ts";
import { renderApp } from "./render-app.tsx";
import { salesRows, salesSummary } from "./sales.ts";
import { session } from "./session.ts";
import { openShift } from "./shifts.ts";

type Answers = {
  outlets?: Outlet[];
  report?: Partial<SalesSummaryReport>;
  /** Where the open shifts are, an outlet with two of them twice. */
  openShifts?: Outlet[];
  user?: Partial<Session>;
};

/** Answers with the data that the design draws, with the changes of the test. */
export function answerHome({
  outlets = [bintaro, denpasar, kemang, sudirman],
  report = { rows: salesRows },
  openShifts = [bintaro, denpasar, kemang, kemang, sudirman],
  user = {},
}: Answers = {}) {
  const answerSales = vi.fn(() => ok(salesSummary(report)));
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          outletIds: outlets.map(({ id }) => id),
          permissions: [
            "reports.view",
            "outlets.view",
            "shifts.view",
            "devices.view",
            "stock.view",
          ],
          ...user,
        }),
      ),
    ),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/reports/sales-summary", answerSales),
    http.get("/api/shifts", ({ request }) =>
      ok(
        request.url.includes("status=open")
          ? openShifts.map((outlet) => openShift(outlet))
          : closedShifts,
        { hasMore: false },
      ),
    ),
    http.get("/api/devices", () => ok(devices, { total: devices.length })),
    http.get("/api/stock-alerts", () =>
      ok(stockAlerts, { total: stockAlerts.length }),
    ),
    http.get("/api/reports/item-sales", () =>
      ok(itemsOfToday, { total: itemsOfToday.length }),
    ),
  );
  return { answerSales };
}

type Home = Answers & {
  url?: string;
  /** Of the browser. */
  time?: string;
  /** Of the browser. */
  timeZone?: string;
};

/** Opens the home page as the design draws it, with the changes of the test. */
export function openHome({
  url = "/",
  // An hour after the figures were read.
  time = "2026-12-20T08:32:00.000Z",
  timeZone = "Asia/Jakarta",
  ...answers
}: Home = {}) {
  vi.stubEnv("TZ", timeZone);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(time) });
  /** The address of each request. */
  const asked: string[] = [];
  apiServer.events.on("request:start", ({ request }) => {
    const { pathname, search } = new URL(request.url);
    asked.push(`${pathname}${search}`);
  });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    apiServer.events.removeAllListeners();
  });

  const answered = answerHome(answers);
  const app = renderApp(url);
  const untilIdle = () =>
    waitFor(() => expect(app.queryClient.isFetching()).toBe(0));
  /**
   * The person is back in the tab, and all that the page asks for then has its
   * answer. `asked` starts anew with the return.
   */
  const comeBackAt = async (time: string) => {
    // An answer that is still to come would be as young as the return.
    await untilIdle();
    asked.length = 0;
    vi.setSystemTime(time);
    window.dispatchEvent(new Event("visibilitychange"));
    // The requests start a moment after the event.
    await new Promise((done) => setTimeout(done));
    await untilIdle();
  };
  return { ...app, ...answered, asked, untilIdle, comeBackAt };
}

/** The text of an element. Intl puts a no-break space into an amount. */
export function textOf({ textContent }: Element): string {
  return textContent.replaceAll("\u00a0", " ");
}

export const findChart = () =>
  screen.findByRole("region", { name: "Penjualan bersih 7 hari terakhir" });
