import type {
  SalesSummaryReport,
  SalesSummaryRow,
  SalesTotals,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro, denpasar, kemang, sudirman } from "./outlets.ts";

export const noSales: SalesTotals = {
  salesCount: 0,
  itemsAmount: 0,
  discountAmount: 0,
  taxAmount: 0,
  totalAmount: 0,
  salesExcludingTaxAmount: 0,
  refundAmount: 0,
  refundTaxAmount: 0,
  passThroughAmount: 0,
  costAmount: null,
  grossProfitAmount: null,
  uncostedAmount: null,
};

export function salesRow(
  { id }: { id: string },
  businessDate: string,
  totals: Partial<SalesTotals>,
): SalesSummaryRow {
  return { outletId: id, businessDate, totals: { ...noSales, ...totals } };
}

export function salesSummary(
  changes: Partial<SalesSummaryReport> = {},
): SalesSummaryReport {
  return {
    businessDateFrom: "2026-12-11",
    businessDateTo: "2026-12-22",
    rows: [],
    // Not the sum of the rows, so that a page that reads it shows zeros.
    grandTotals: noSales,
    dataAsOf: "2026-12-20T07:32:00.000Z",
    ...changes,
  };
}

// The home page as the design draws it, on Sunday 20 December 2026 at 14.32.
export const salesRows = [
  salesRow(bintaro, "2026-12-13", { salesCount: 90, totalAmount: 2_400_000 }),
  salesRow(kemang, "2026-12-13", { salesCount: 81, totalAmount: 1_939_980 }),
  salesRow(bintaro, "2026-12-14", { salesCount: 135, totalAmount: 3_420_000 }),
  salesRow(denpasar, "2026-12-15", { salesCount: 124, totalAmount: 3_180_000 }),
  salesRow(kemang, "2026-12-16", { salesCount: 138, totalAmount: 3_530_000 }),
  salesRow(sudirman, "2026-12-17", { salesCount: 129, totalAmount: 3_310_000 }),
  salesRow(kemang, "2026-12-18", { salesCount: 157, totalAmount: 4_030_000 }),
  salesRow(bintaro, "2026-12-19", { salesCount: 96, totalAmount: 2_750_000 }),
  salesRow(sudirman, "2026-12-19", { salesCount: 101, totalAmount: 2_500_000 }),
  salesRow(bintaro, "2026-12-20", { salesCount: 44, totalAmount: 1_120_000 }),
  salesRow(denpasar, "2026-12-20", {
    salesCount: 31,
    totalAmount: 883_000,
    refundAmount: 18_000,
  }),
  salesRow(kemang, "2026-12-20", {
    salesCount: 63,
    totalAmount: 1_720_000,
    refundAmount: 36_000,
  }),
  salesRow(sudirman, "2026-12-20", { salesCount: 48, totalAmount: 1_196_000 }),
];
