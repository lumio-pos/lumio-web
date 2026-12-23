import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Outlet,
  SalesTotals,
} from "../../lib/api/generated/model/index.valibot.ts";
import { addDays, businessDateAt } from "../../lib/business-date.ts";
import { createQueryClient } from "../../lib/query-client.ts";
import { apiServer, ok } from "../../testing/api-server.ts";
import { bintaro, denpasar, kemang, sudirman } from "../../testing/outlets.ts";
import { salesRow, salesRows, salesSummary } from "../../testing/sales.ts";
import { session } from "../../testing/session.ts";
import type { HomeOutlet } from "./outlets.ts";
import {
  hasSales,
  salesSummaryQuery,
  type SalesSum,
  sumLastSevenDays,
  sumSales,
} from "./sales-summary.ts";

const inView = (
  { id, name, timeZone }: Outlet,
  today = "2026-12-20",
): HomeOutlet => ({ id, name, timeZone, today });

const outlets = [bintaro, denpasar, kemang, sudirman].map((one) => inView(one));

test("adds up today and the same weekday a week ago", () => {
  expect(sumSales(salesRows, outlets, { daysAgo: 0 })).toEqual({
    netAmount: 4_865_000,
    refundAmount: 54_000,
    salesCount: 186,
    averageAmount: 26_156,
  });
  expect(sumSales(salesRows, outlets, { daysAgo: 7 })).toEqual({
    netAmount: 4_339_980,
    refundAmount: 0,
    salesCount: 171,
    averageAmount: 25_380,
  });
});

test("adds up the last seven days, without the one a week ago", () => {
  expect(sumLastSevenDays(salesRows, outlets)).toEqual({
    days: [
      { date: "2026-12-14", netAmount: 3_420_000, salesCount: 135 },
      { date: "2026-12-15", netAmount: 3_180_000, salesCount: 124 },
      { date: "2026-12-16", netAmount: 3_530_000, salesCount: 138 },
      { date: "2026-12-17", netAmount: 3_310_000, salesCount: 129 },
      { date: "2026-12-18", netAmount: 4_030_000, salesCount: 157 },
      { date: "2026-12-19", netAmount: 5_250_000, salesCount: 197 },
      { date: "2026-12-20", netAmount: 4_865_000, salesCount: 186 },
    ],
    totalAmount: 27_585_000,
  });
});

test("gives each outlet a line of its own", () => {
  const lines = outlets.map((one) =>
    sumSales(salesRows, [one], { daysAgo: 0 }),
  );

  expect(
    lines.map(({ netAmount, salesCount }) => [netAmount, salesCount]),
  ).toEqual([
    [1_120_000, 44],
    [865_000, 31],
    [1_684_000, 63],
    [1_196_000, 48],
  ]);
});

test("adds outlets on different dates by the distance from their own today", () => {
  const ahead = inView(denpasar, "2026-12-21");
  const behind = inView(bintaro);
  // Every row has its own digit, so a sum tells which rows are in it.
  const sale = (of: HomeOutlet, date: string, totalAmount: number) =>
    salesRow(of, date, { salesCount: 1, totalAmount });
  const sales = [
    sale(ahead, "2026-12-21", 1),
    sale(ahead, "2026-12-20", 20),
    sale(ahead, "2026-12-14", 300),
    sale(behind, "2026-12-21", 4_000),
    sale(behind, "2026-12-20", 50_000),
    sale(behind, "2026-12-19", 600_000),
    sale(behind, "2026-12-13", 7_000_000),
  ];
  const netAmount = (daysAgo: number) =>
    sumSales(sales, [ahead, behind], { daysAgo }).netAmount;

  expect(netAmount(0)).toBe(50_001);
  expect(netAmount(1)).toBe(600_020);
  expect(netAmount(7)).toBe(7_000_300);

  const { days, totalAmount } = sumLastSevenDays(sales, [ahead, behind]);
  expect(days.slice(-2)).toEqual([
    { date: "2026-12-19", netAmount: 600_020, salesCount: 2 },
    { date: "2026-12-20", netAmount: 50_001, salesCount: 2 },
  ]);
  expect(totalAmount).toBe(650_021);
});

test.each<{ day: string; today: Partial<SalesTotals>[]; sum: SalesSum }>([
  {
    day: "more paid back than sold",
    today: [{ salesCount: 2, totalAmount: 20_000, refundAmount: 74_000 }],
    sum: {
      netAmount: -54_000,
      refundAmount: 74_000,
      salesCount: 2,
      averageAmount: -27_000,
    },
  },
  {
    day: "a refund and no sale",
    today: [{ refundAmount: 54_000 }],
    sum: {
      netAmount: -54_000,
      refundAmount: 54_000,
      salesCount: 0,
      averageAmount: 0,
    },
  },
  {
    day: "no row",
    today: [],
    sum: { netAmount: 0, refundAmount: 0, salesCount: 0, averageAmount: 0 },
  },
])("adds up a day with $day", ({ today, sum }) => {
  const sales = today.map((totals) => salesRow(kemang, "2026-12-20", totals));

  expect(sumSales(sales, [inView(kemang)], { daysAgo: 0 })).toEqual(sum);
  expect(sumLastSevenDays(sales, [inView(kemang)]).totalAmount).toBe(
    sum.netAmount,
  );
});

test("knows outlets without a sale on any day of the report", () => {
  // Older than the days that the page shows.
  const old = [salesRow(bintaro, "2026-12-11", { refundAmount: 18_000 })];

  expect(hasSales(old, [inView(bintaro), inView(kemang)])).toBe(true);
  expect(hasSales(old, [inView(kemang)])).toBe(false);
  expect(hasSales([], [inView(bintaro)])).toBe(false);
});

const report = salesSummary({ rows: salesRows });

/** The answer to the query of a moment, and the parameters it asked with. */
async function readReport(browserNow: string) {
  let asked = {};
  apiServer.use(
    http.get("/api/reports/sales-summary", ({ request }) => {
      asked = Object.fromEntries(new URL(request.url).searchParams);
      return ok(report);
    }),
  );
  const query = salesSummaryQuery(session(), new Date(browserNow));
  return { answer: await createQueryClient().fetchQuery(query), asked };
}

test("reads one range for all outlets", async () => {
  // Half past midnight on 21 December in Jakarta.
  const { answer, asked } = await readReport("2026-12-20T17:30:00.000Z");

  expect(answer).toEqual(report);
  expect(asked).toEqual({
    businessDateFrom: "2026-12-12",
    businessDateTo: "2026-12-23",
  });
});

test("the range reaches the outlet furthest behind when the clock is a day fast", async () => {
  const today = businessDateAt(new Date("2026-12-20T07:32:00.000Z"), {
    timeZone: "Asia/Jakarta",
    businessDayCutoff: "23:59",
  });
  const { asked } = await readReport("2026-12-21T07:32:00.000Z");

  expect(today).toBe("2026-12-19");
  expect(asked).toMatchObject({ businessDateFrom: addDays(today, -7) });
});

test("the range reaches the outlet furthest ahead when the clock is a day slow", async () => {
  const today = businessDateAt(new Date("2026-12-20T15:30:00.000Z"), {
    timeZone: "Asia/Jayapura",
    businessDayCutoff: "00:00",
  });
  const { asked } = await readReport("2026-12-19T15:30:00.000Z");

  expect(today).toBe("2026-12-21");
  expect(asked).toMatchObject({ businessDateTo: today });
});
