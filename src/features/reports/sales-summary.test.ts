import { expect, test } from "vitest";
import { bintaro, kemang } from "../../testing/outlets.ts";
import { noSales, salesRow, salesSummary } from "../../testing/sales.ts";
import { averageAmount, netAmount, sumByDate } from "./sales-summary.ts";

test("adds up the outlets of each date, the latest first", () => {
  const report = salesSummary({
    businessDateFrom: "2026-12-30",
    businessDateTo: "2027-01-01",
    rows: [
      salesRow(bintaro, "2026-12-30", {
        salesCount: 2,
        totalAmount: 50_000,
        discountAmount: 1_000,
        refundAmount: 5_000,
        taxAmount: 4_500,
        passThroughAmount: 200_000,
      }),
      salesRow(kemang, "2027-01-01", { salesCount: 1, totalAmount: 10_000 }),
      salesRow(kemang, "2026-12-30", {
        salesCount: 3,
        totalAmount: 70_000,
        discountAmount: 2_000,
        refundAmount: 6_000,
        taxAmount: 6_400,
        passThroughAmount: -50_000,
      }),
    ],
  });

  const days = sumByDate(report);

  expect(days.map(({ date }) => date)).toEqual([
    "2027-01-01",
    "2026-12-31",
    "2026-12-30",
  ]);
  expect(days[1].figures).toEqual({
    salesCount: 0,
    totalAmount: 0,
    discountAmount: 0,
    refundAmount: 0,
    taxAmount: 0,
    passThroughAmount: 0,
  });
  expect(days[2].figures).toEqual({
    salesCount: 5,
    totalAmount: 120_000,
    discountAmount: 3_000,
    refundAmount: 11_000,
    taxAmount: 10_900,
    passThroughAmount: 150_000,
  });
});

test.each([
  {
    salesCount: 1057,
    totalAmount: 27_735_000,
    refundAmount: 150_000,
    average: 26_097,
  },
  { salesCount: 0, totalAmount: 0, refundAmount: 18_000, average: 0 },
  { salesCount: 2, totalAmount: 10_000, refundAmount: 15_001, average: -2_500 },
])(
  "$salesCount sales of $totalAmount with $refundAmount back are $average each",
  ({ average, ...totals }) => {
    expect(averageAmount({ ...noSales, ...totals })).toBe(average);
  },
);

test("more paid back than sold is below zero", () => {
  expect(netAmount({ ...noSales, refundAmount: 18_000 })).toBe(-18_000);
});
