import type {
  ProfitReport,
  ProfitRow,
  ProfitTotals,
} from "../lib/api/generated/model/index.valibot.ts";
import { now } from "./now.ts";

type Entry = Partial<
  Pick<
    ProfitTotals,
    | "netSalesExcludingTaxAmount"
    | "costAmount"
    | "uncostedAmount"
    | "drawerExpenseAmount"
    | "enteredExpenseAmount"
  >
>;

/** The profits as the API works them out of the rest, with 4 decimals at most. */
export function profitTotals({
  netSalesExcludingTaxAmount = 0,
  costAmount = "0",
  uncostedAmount = 0,
  drawerExpenseAmount = 0,
  enteredExpenseAmount = 0,
}: Entry = {}): ProfitTotals {
  const gross =
    netSalesExcludingTaxAmount - uncostedAmount - Number(costAmount);
  const net = gross - drawerExpenseAmount - enteredExpenseAmount;
  return {
    netSalesExcludingTaxAmount,
    costAmount,
    uncostedAmount,
    grossProfitAmount: toDecimal(gross),
    drawerExpenseAmount,
    enteredExpenseAmount,
    netProfitAmount: toDecimal(net),
  };
}

const toDecimal = (amount: number) => String(Number(amount.toFixed(4)));

export function profitRow(businessDate: string, entry: Entry): ProfitRow {
  return { businessDate, totals: profitTotals(entry) };
}

/** A week in which the rent is paid on Friday. Every cost is known. */
export const profitWeek = [
  profitRow("2026-12-18", {
    netSalesExcludingTaxAmount: 3_650_000,
    costAmount: "1460000",
    enteredExpenseAmount: 4_500_000,
  }),
  profitRow("2026-12-19", {
    netSalesExcludingTaxAmount: 4_760_000,
    costAmount: "1904000.5",
    drawerExpenseAmount: 85_000,
  }),
  profitRow("2026-12-20", {
    netSalesExcludingTaxAmount: 4_420_000,
    costAmount: "1768000.25",
    drawerExpenseAmount: 40_000,
    enteredExpenseAmount: 350_000,
  }),
];

/** What the API answers to an address, about its dates. */
export function profitReportFor(
  { searchParams }: URL,
  week: ProfitRow[] = profitWeek,
): ProfitReport {
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "";
  const rows = week.filter(
    ({ businessDate }) => from <= businessDate && businessDate <= to,
  );
  const sum = (key: keyof ProfitTotals) =>
    rows.reduce((total, { totals }) => total + Number(totals[key]), 0);
  return {
    businessDateFrom: from,
    businessDateTo: to,
    rows,
    grandTotals: profitTotals({
      netSalesExcludingTaxAmount: sum("netSalesExcludingTaxAmount"),
      costAmount: toDecimal(sum("costAmount")),
      uncostedAmount: sum("uncostedAmount"),
      drawerExpenseAmount: sum("drawerExpenseAmount"),
      enteredExpenseAmount: sum("enteredExpenseAmount"),
    }),
    dataAsOf: now.toISOString(),
  };
}
