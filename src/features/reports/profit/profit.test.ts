import { expect, test } from "vitest";
import { profitRow, profitTotals } from "../../../testing/profit.ts";
import { toDays, toFigures } from "./profit.ts";

test.each(["1000.5", "1000.4999", "1000.0001", "0.5", "-0.5", "-20.75", "0"])(
  "the rounded figures add up with a cost of %s, also below zero",
  (costAmount) => {
    for (const sales of [0, 900, 5000]) {
      const figures = toFigures(
        profitTotals({
          netSalesExcludingTaxAmount: sales,
          costAmount,
          uncostedAmount: 100,
          drawerExpenseAmount: 300,
          enteredExpenseAmount: 700,
        }),
      );

      expect(figures.gross).toBe(sales - 100 - figures.cost);
      expect(figures.net).toBe(figures.gross - 300 - 700);
      expect(Math.abs(figures.cost - Number(costAmount))).toBeLessThan(0.51);
    }
  },
);

test("a date without a row has a line of zeros", () => {
  const days = toDays({
    businessDateFrom: "2026-12-18",
    businessDateTo: "2026-12-20",
    rows: [profitRow("2026-12-19", { enteredExpenseAmount: 5000 })],
    grandTotals: profitTotals(),
    dataAsOf: "2026-12-20T07:32:00.000Z",
  });

  expect(days.map(({ date, figures }) => [date, figures.net])).toEqual([
    ["2026-12-20", 0],
    ["2026-12-19", -5000],
    ["2026-12-18", 0],
  ]);
});
