import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  Outlet,
  SalesSummaryRow,
  SalesTotals,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { now } from "./now.ts";
import { openPage } from "./open-page.tsx";
import { bintaro, denpasar, kemang, sudirman } from "./outlets.ts";
import { noSales, salesRow, salesSummary } from "./sales.ts";

/** The week of the design: the figures of one outlet on one date in each row. */
export const weekRows = [
  day(bintaro, "2026-12-20", [44, 1_120_000, 31_000, 0, 101_800]),
  day(denpasar, "2026-12-20", [31, 883_000, 20_000, 18_000, 80_300]),
  day(kemang, "2026-12-20", [63, 1_720_000, 50_000, 36_000, 156_400]),
  day(sudirman, "2026-12-20", [48, 1_196_000, 30_000, 0, 108_700]),
  day(bintaro, "2026-12-19", [99, 2_786_000, 148_000, 46_000, 253_300]),
  day(sudirman, "2026-12-19", [102, 2_500_000, 0, 0, 227_200]),
  day(kemang, "2026-12-18", [154, 4_020_000, 105_000, 0, 365_500]),
  day(sudirman, "2026-12-17", [127, 3_328_000, 80_000, 18_000, 302_500]),
  day(kemang, "2026-12-16", [136, 3_550_000, 92_000, 0, 322_700]),
  day(denpasar, "2026-12-15", [122, 3_212_000, 74_000, 32_000, 292_000]),
  day(bintaro, "2026-12-14", [131, 3_420_000, 86_000, 0, 310_900]),
];

type Figures = [
  salesCount: number,
  totalAmount: number,
  discountAmount: number,
  refundAmount: number,
  taxAmount: number,
];

function day(outlet: Outlet, date: string, figures: Figures) {
  const [salesCount, totalAmount, discountAmount, refundAmount, taxAmount] =
    figures;
  return salesRow(outlet, date, {
    salesCount,
    totalAmount,
    discountAmount,
    refundAmount,
    taxAmount,
  });
}

function addUp(rows: SalesSummaryRow[]): SalesTotals {
  const sum = { ...noSales };
  for (const { totals } of rows) {
    for (const key of Object.keys(sum) as (keyof SalesTotals)[]) {
      sum[key] += totals[key];
    }
  }
  return sum;
}

type Answers = {
  outlets?: Outlet[];
  sales?: SalesSummaryRow[];
  user?: Partial<Session>;
  /** Of the browser and of the server. */
  time?: Date;
  /** Of the browser. */
  timeZone?: string;
};

/**
 * Opens a page of the reports with the data that the design draws, with the
 * changes of the test. The answers are about the dates and the outlet that the
 * page asks for.
 */
export function openReport(
  url: string,
  {
    outlets = [bintaro, denpasar, kemang, sudirman],
    sales = weekRows,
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
    http.get("/api/reports/sales-summary", ({ request }) => {
      const { from, to, isAsked } = readParams(request.url);
      const rows = sales.filter(isAsked);
      return ok(
        salesSummary({
          businessDateFrom: from,
          businessDateTo: to,
          rows,
          grandTotals: addUp(rows),
          dataAsOf: time.toISOString(),
        }),
      );
    }),
  );
  return openPage(url, { outletIds: outlets.map(({ id }) => id), ...user });
}

function readParams(url: string) {
  const { searchParams } = new URL(url);
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "";
  const outletId = searchParams.get("outletId");
  return {
    from,
    to,
    isAsked: (row: { businessDate: string; outletId: string }) =>
      from <= row.businessDate &&
      row.businessDate <= to &&
      (outletId === null || outletId === row.outletId),
  };
}
