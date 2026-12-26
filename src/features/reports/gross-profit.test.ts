import { expect, test } from "vitest";
import { session } from "../../testing/session.ts";
import { addProfit, readProfit, roundProfit } from "./gross-profit.ts";
import { itemSalesQuery } from "./item-sales.ts";
import { salesSummaryQuery } from "./sales-summary.ts";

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

test("an answer with costs is not kept for a role that lost them", () => {
  const view = { params: undefined };
  const manager = session({ permissions: ["reports.view", "costs.view"] });
  const without = session({ permissions: ["reports.view"] });

  for (const query of [salesSummaryQuery, itemSalesQuery]) {
    expect(query(manager, view).queryKey).not.toEqual(
      query(without, view).queryKey,
    );
  }
});
