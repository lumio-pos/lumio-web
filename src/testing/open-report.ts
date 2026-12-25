import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  ItemSalesRow,
  Outlet,
  SalesSummaryRow,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { now } from "./now.ts";
import { openPage } from "./open-page.tsx";
import { bintaro, denpasar, kemang, sudirman } from "./outlets.ts";
import { itemSalesFor, itemTotalsFor, salesReportFor } from "./reports.ts";

type Answers = {
  outlets?: Outlet[];
  sales?: SalesSummaryRow[];
  /** In the order of their dates. */
  items?: ItemSalesRow[];
  user?: Partial<Session>;
  /** Of the browser and of the server. */
  time?: Date;
  /** Of the browser. */
  timeZone?: string;
};

/**
 * Opens a page of the reports with the data that the design draws, with the
 * changes of the test.
 */
export function openReport(
  url: string,
  {
    outlets = [bintaro, denpasar, kemang, sudirman],
    sales,
    items,
    user,
    time = now,
    timeZone = "Asia/Jakarta",
  }: Answers = {},
) {
  vi.stubEnv("TZ", timeZone);
  vi.useFakeTimers({ toFake: ["Date"], now: time });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  apiServer.use(
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/reports/sales-summary", ({ request }) =>
      ok(salesReportFor(new URL(request.url), sales, time)),
    ),
    http.get("/api/reports/item-sales", ({ request }) => {
      const { lines, total } = itemSalesFor(new URL(request.url), items);
      return ok(lines, { total });
    }),
    http.get("/api/reports/item-sales/totals", ({ request }) => {
      const { totals, total } = itemTotalsFor(new URL(request.url), items);
      return ok(totals, { total });
    }),
  );
  return openPage(url, { outletIds: outlets.map(({ id }) => id), ...user });
}
