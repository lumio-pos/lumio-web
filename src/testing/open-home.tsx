import { screen } from "@testing-library/react";
import { http } from "msw";
import { onTestFinished, vi } from "vitest";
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
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  return { ...answerHome(answers), ...renderApp(url) };
}

/** The text of an element. Intl puts a no-break space into an amount. */
export function textOf({ textContent }: Element): string {
  return textContent.replaceAll("\u00a0", " ");
}

export const findChart = () =>
  screen.findByRole("region", { name: "Penjualan bersih 7 hari terakhir" });
