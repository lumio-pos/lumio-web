import { defineMessages } from "react-intl";
import type {
  SalesTotals,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";

export const profitNames = defineMessages({
  uncosted: {
    id: "reports.grossProfit.uncosted",
    defaultMessage: "Tanpa data modal",
  },
  cost: { id: "reports.grossProfit.cost", defaultMessage: "Modal barang" },
  profit: { id: "reports.grossProfit.profit", defaultMessage: "Laba kotor" },
});

/** In rupiah. A cost has up to four decimals, and so has the profit. */
export type GrossProfit = {
  /** Sales without a known cost. They are in no profit. */
  uncosted: number;
  cost: number;
  profit: number;
};

/** Of a date or a product without a sale. */
export const noProfit: GrossProfit = { uncosted: 0, cost: 0, profit: 0 };

type ProfitFields = Pick<
  SalesTotals,
  "uncostedAmount" | "costAmount" | "grossProfitAmount"
>;

/**
 * For the key of a report: the API leaves the costs out of its answer for a role
 * that does not see them, and a role can change while an answer is kept.
 */
export function costScope({ permissions }: Session): string {
  return permissions.includes("costs.view") ? "with costs" : "without costs";
}

/** Undefined for a role that does not see costs. */
export function readProfit({
  uncostedAmount,
  costAmount,
  grossProfitAmount,
}: ProfitFields): GrossProfit | undefined {
  if (
    uncostedAmount === null ||
    costAmount === null ||
    grossProfitAmount === null
  ) {
    return undefined;
  }
  return {
    uncosted: uncostedAmount,
    cost: Number(costAmount),
    profit: Number(grossProfitAmount),
  };
}

/** Undefined when neither side is known. */
export function addProfit(
  a: GrossProfit | undefined,
  b: GrossProfit | undefined,
): GrossProfit | undefined {
  if (!a || !b) return a ?? b;
  return {
    uncosted: a.uncosted + b.uncosted,
    cost: addDecimals(a.cost, b.cost),
    profit: addDecimals(a.profit, b.profit),
  };
}

/**
 * Whether the profit leaves something out. Also below zero, after a refund of
 * what has no known cost.
 */
export function isIncomplete(figures: GrossProfit | undefined): boolean {
  return figures !== undefined && figures.uncosted !== 0;
}

/** Without the error that a sum of fractions gathers, such as 0.1 + 0.2. */
function addDecimals(a: number, b: number): number {
  return Math.round((a + b) * 10_000) / 10_000;
}

/** In whole rupiah, for the page. */
export function roundProfit(figures: GrossProfit): GrossProfit {
  return {
    uncosted: figures.uncosted,
    // Half a rupiah goes up in the profit and down in the cost, or the two
    // could miss the sales by one.
    cost: 0 - Math.round(-figures.cost),
    profit: Math.round(figures.profit),
  };
}
