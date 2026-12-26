import type {
  Expense,
  Outlet,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro, kemang } from "./outlets.ts";

export function expense(end: string, changes: Partial<Expense> = {}): Expense {
  return {
    id: `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9d${end}`,
    outletId: null,
    businessDate: "2026-12-18",
    kind: "rent",
    amount: 4_500_000,
    note: null,
    createdAt: "2026-12-18T03:00:00.000Z",
    ...changes,
  };
}

const at = ({ id }: Outlet) => ({ outletId: id });

/** The costs of the week, the latest date first. */
export const weekExpenses = [
  expense("01", {
    ...at(kemang),
    businessDate: "2026-12-20",
    kind: "other",
    amount: 350_000,
    note: "Servis mesin kopi",
  }),
  expense("02", {
    ...at(bintaro),
    businessDate: "2026-12-19",
    kind: "utilities",
    amount: 725_000,
    note: "Listrik Desember",
  }),
  expense("03"),
];

/** What the API answers to an address: a page of its dates and its outlet. */
export function expensesFor(
  { searchParams }: URL,
  all: Expense[],
): { rows: Expense[]; total: number } {
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "9999";
  const outletId = searchParams.get("outletId");
  const page = Number(searchParams.get("page"));
  const pageSize = Number(searchParams.get("pageSize"));
  const found = all
    .filter(
      (each) =>
        from <= each.businessDate &&
        each.businessDate <= to &&
        (outletId === null || outletId === each.outletId),
    )
    .toSorted((a, b) => b.businessDate.localeCompare(a.businessDate));
  const start = (page - 1) * pageSize;
  return { rows: found.slice(start, start + pageSize), total: found.length };
}
