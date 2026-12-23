import { screen } from "@testing-library/react";
import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  Outlet,
  SalesSummaryReport,
  Session,
  Shift,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { renderApp } from "./render-app.tsx";
import {
  bintaro,
  denpasar,
  kemang,
  salesRows,
  salesSummary,
  sudirman,
} from "./sales.ts";
import { session } from "./session.ts";

type Home = {
  url?: string;
  /** Of the browser. */
  timeZone?: string;
  outlets?: Outlet[];
  report?: Partial<SalesSummaryReport>;
  /** Where the open shifts are, an outlet with two of them twice. */
  openShifts?: Outlet[];
  user?: Partial<Session>;
};

/** Opens the home page as the design draws it, with the changes of the test. */
export function openHome({
  url = "/",
  timeZone = "Asia/Jakarta",
  outlets = [bintaro, denpasar, kemang, sudirman],
  report = { rows: salesRows },
  openShifts = [bintaro, denpasar, kemang, kemang, sudirman],
  user = {},
}: Home = {}) {
  vi.stubEnv("TZ", timeZone);
  // An hour after the figures were read.
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-20T08:32:00.000Z"),
  });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const answerSales = vi.fn(() => ok(salesSummary(report)));
  const answerShifts = vi.fn(() =>
    ok(
      openShifts.map(({ id: outletId }) => ({ outletId }) as Shift),
      { hasMore: false },
    ),
  );
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          outletIds: outlets.map(({ id }) => id),
          permissions: ["reports.view", "outlets.view", "shifts.view"],
          ...user,
        }),
      ),
    ),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/reports/sales-summary", answerSales),
    http.get("/api/shifts", answerShifts),
  );
  return { ...renderApp(url), answerSales, answerShifts };
}

/** The text of an element. Intl puts a no-break space into an amount. */
export function textOf({ textContent }: Element): string {
  return textContent.replaceAll("\u00a0", " ");
}

export const findChart = () =>
  screen.findByRole("region", { name: "Penjualan bersih 7 hari terakhir" });
