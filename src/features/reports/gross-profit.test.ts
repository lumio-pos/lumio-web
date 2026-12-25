import { expect, test } from "vitest";
import { addProfit, readProfit, roundProfit } from "./gross-profit.ts";

test("a role that does not see costs gets no profit", () => {
  expect(
    readProfit({
      costAmount: null,
      grossProfitAmount: null,
      uncostedAmount: null,
    }),
  ).toBeUndefined();
});

test("decimals add up without an error of their own", () => {
  const line = { uncosted: 5, cost: 0.1, profit: -0.7 };

  const sum = addProfit(addProfit(undefined, line), {
    ...line,
    cost: 0.2,
    profit: 0.6,
  });

  expect(sum).toEqual({ uncosted: 10, cost: 0.3, profit: -0.1 });
});

test.each([
  { income: 10_000, cost: 4_000.5 },
  { income: 10_000, cost: 12_000.5 },
  { income: -10_000, cost: -4_000.5 },
  { income: 10_000, cost: 4_000.25 },
])(
  "the whole rupiah of $cost and its profit add up to $income",
  ({ income, cost }) => {
    const rounded = roundProfit({ uncosted: 0, cost, profit: income - cost });

    expect(rounded.cost + rounded.profit).toBe(income);
  },
);
