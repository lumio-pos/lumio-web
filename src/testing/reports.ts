import type {
  ItemSalesRow,
  ItemSalesTotal,
  Outlet,
  SalesSummaryReport,
  SalesSummaryRow,
  SalesTotals,
} from "../lib/api/generated/model/index.valibot.ts";
import { itemSales } from "./home.ts";
import { now } from "./now.ts";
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
  const { costAmount, grossProfitAmount, uncostedAmount, ...sum } = noSales;
  for (const { totals } of rows) {
    for (const key of Object.keys(sum) as (keyof typeof sum)[]) {
      sum[key] += totals[key];
    }
  }
  const addKnown = (
    key: "costAmount" | "grossProfitAmount" | "uncostedAmount",
  ) =>
    rows.some(({ totals }) => totals[key] !== null)
      ? rows.reduce((all, { totals }) => all + Number(totals[key]), 0)
      : null;
  return {
    ...noSales,
    ...sum,
    costAmount: addKnown("costAmount")?.toString() ?? null,
    grossProfitAmount: addKnown("grossProfitAmount")?.toString() ?? null,
    uncostedAmount: addKnown("uncostedAmount"),
  };
}

const monday = { businessDate: "2026-12-14" };

/** The products of the design. The first one was sold in two outlets. */
export const weekItems = [
  itemSales(bintaro, "Es Kopi Susu Gula Aren", 200, 4_400_000, {
    ...monday,
    discountAmount: 100_000,
  }),
  itemSales(kemang, "Aqua 600 ml", 178, 1_068_000, monday),
  itemSales(kemang, "Es Kopi Susu Gula Aren", 212, 4_664_000, {
    discountAmount: 128_000,
  }),
  itemSales(bintaro, "Es Teh Leci", 97, 1_940_000, { discountAmount: 42_000 }),
  itemSales(sudirman, "Nasi Goreng Kampung Telur Mata Sapi", 131, 4_192_000, {
    discountAmount: 96_000,
  }),
  itemSales(kemang, "Americano", 246, 4_428_000, { discountAmount: 112_000 }),
  itemSales(denpasar, "Roti Bakar Cokelat Keju", 52, 1_144_000, {
    discountAmount: 30_000,
  }),
  itemSales(denpasar, "Teh Botol Sosro 450 ml", 153, 1_224_000),
  itemSales(
    denpasar,
    "Croissant Cokelat Almond dengan Taburan Gula Halus",
    118,
    3_304_000,
    { discountAmount: 84_000 },
  ),
];

/** What the API answers to an address, about its dates and its outlet. */
export function salesReportFor(
  url: URL,
  sales = weekRows,
  time = now,
): SalesSummaryReport {
  const { from, to, isAsked } = readParams(url);
  const rows = sales.filter(isAsked);
  return salesSummary({
    businessDateFrom: from,
    businessDateTo: to,
    rows,
    grandTotals: addUp(rows),
    dataAsOf: time.toISOString(),
  });
}

/** One page of the lines. */
export function itemSalesFor(
  url: URL,
  items = weekItems,
): { lines: ItemSalesRow[]; total: number } {
  const { page, pageSize, isAsked } = readParams(url);
  const lines = items.filter(isAsked);
  const start = (page - 1) * pageSize;
  return { lines: lines.slice(start, start + pageSize), total: lines.length };
}

/** One page of what the lines add up to, by the ids of the items. */
export function itemTotalsFor(
  url: URL,
  items = weekItems,
): { totals: ItemSalesTotal[]; total: number } {
  const { page, pageSize, isAsked } = readParams(url);
  const totals = new Map<string, ItemSalesTotal>();
  for (const line of items.filter(isAsked)) {
    const { businessDate: _date, outletId: _outlet, ...figures } = line;
    const sum = totals.get(line.itemId);
    totals.set(
      line.itemId,
      sum
        ? {
            ...figures,
            quantity: sum.quantity + line.quantity,
            itemsAmount: sum.itemsAmount + line.itemsAmount,
            discountAmount: sum.discountAmount + line.discountAmount,
            passThroughAmount: sum.passThroughAmount + line.passThroughAmount,
            costAmount: addDecimals(sum.costAmount, line.costAmount),
            grossProfitAmount: addDecimals(
              sum.grossProfitAmount,
              line.grossProfitAmount,
            ),
            uncostedAmount:
              sum.uncostedAmount === null || line.uncostedAmount === null
                ? null
                : sum.uncostedAmount + line.uncostedAmount,
          }
        : figures,
    );
  }
  const start = (page - 1) * pageSize;
  return {
    totals: [...totals.values()]
      .sort((a, b) => (a.itemId < b.itemId ? -1 : 1))
      .slice(start, start + pageSize),
    total: totals.size,
  };
}

const addDecimals = (a: string | null, b: string | null) =>
  a === null || b === null
    ? null
    : String(Math.round((Number(a) + Number(b)) * 10_000) / 10_000);

function readParams({ searchParams }: URL) {
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "";
  const outletId = searchParams.get("outletId");
  return {
    from,
    to,
    page: Number(searchParams.get("page")),
    pageSize: Number(searchParams.get("pageSize")),
    isAsked: (row: { businessDate: string; outletId: string }) =>
      from <= row.businessDate &&
      row.businessDate <= to &&
      (outletId === null || outletId === row.outletId),
  };
}
