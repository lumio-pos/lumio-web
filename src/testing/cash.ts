import type {
  CashMovement,
  CashMovementReason,
  CashMovementReportRow,
  CashSummaryReport,
  CashSummaryRow,
} from "../lib/api/generated/model/index.valibot.ts";
import { now } from "./now.ts";
import { bintaro, denpasar } from "./outlets.ts";

const id = (number: number) =>
  `0196a3f0-7b3c-7d2e-9c1a-${String(number).padStart(12, "0")}`;
const budi = { id: id(901), name: "Budi Santoso" };
const sari = { id: id(902), name: "Sari Lestari" };

type Changes = Partial<
  Omit<CashMovementReportRow, "movement"> & Omit<CashMovement, "id">
>;

export function cashRecord(
  number: number,
  {
    businessDate = "2026-12-19",
    outletId = bintaro.id,
    ...changes
  }: Changes = {},
): CashMovementReportRow {
  const createdAt = changes.createdAt ?? `${businessDate}T04:20:00.000Z`;
  return {
    businessDate,
    outletId,
    movement: {
      id: id(number),
      shiftId: id(800),
      kind: "pay_out",
      amount: 35_000,
      note: "Beli es batu 2 karung",
      reason: "expense",
      createdBy: budi,
      createdAt,
      receivedAt: createdAt,
      ...changes,
    },
  };
}

/** Of the last seven days, in the order in which they were made. */
export const weekCash = [
  cashRecord(1, {
    businessDate: "2026-12-14",
    kind: "pay_in",
    amount: 500_000,
    reason: "float_added",
    note: "Uang kecil dari bank",
  }),
  cashRecord(2, {
    businessDate: "2026-12-16",
    amount: 50_000,
    note: "Galon 2 buah",
  }),
  // Taken back by the next one.
  cashRecord(3, { businessDate: "2026-12-17", amount: 80_000, note: "Parkir" }),
  cashRecord(4, {
    businessDate: "2026-12-17",
    createdAt: "2026-12-17T04:25:00.000Z",
    kind: "pay_in",
    amount: 80_000,
    note: "Parkir",
  }),
  cashRecord(5, {
    businessDate: "2026-12-18",
    outletId: denpasar.id,
    amount: 1_500_000,
    reason: "bank_deposit",
    note: "Setoran BCA",
    createdBy: sari,
  }),
  cashRecord(6, {
    businessDate: "2026-12-18",
    outletId: denpasar.id,
    // After midnight in Denpasar, in the shift of the day before.
    createdAt: "2026-12-18T16:30:00.000Z",
    amount: 25_000,
    note: "Kantong plastik",
    createdBy: sari,
  }),
  cashRecord(7),
  cashRecord(8, {
    businessDate: "2026-12-20",
    amount: 10_000,
    reason: null,
    note: null,
    createdBy: { id: id(903), name: null },
  }),
];

const reasons: (CashMovementReason | null)[] = [
  "stock_purchase",
  "expense",
  "bank_deposit",
  "owner_withdrawal",
  "float_added",
  "cash_withdrawal",
  "other",
  null,
];

/** Adds the records up as the API does. */
export function cashSummaryFor(
  url: URL,
  records = weekCash,
): CashSummaryReport {
  const found = recordsIn(url, records);
  const rows = reasons.flatMap((reason): CashSummaryRow[] => {
    const own = found.filter(({ movement }) => movement.reason === reason);
    const payIns = own.filter(({ movement }) => movement.kind === "pay_in");
    const payOuts = own.filter(({ movement }) => movement.kind === "pay_out");
    const payInAmount = addUp(payIns);
    const payOutAmount = addUp(payOuts);
    return own.length === 0
      ? []
      : [
          {
            reason,
            payInCount: payIns.length,
            payInAmount,
            payOutCount: payOuts.length,
            payOutAmount,
            netAmount: payInAmount - payOutAmount,
          },
        ];
  });
  return {
    businessDateFrom: url.searchParams.get("businessDateFrom") ?? "",
    businessDateTo: url.searchParams.get("businessDateTo") ?? "",
    rows,
    dataAsOf: now.toISOString(),
  };
}

/** One page of the records that the address asks for. */
export function cashRecordsFor(url: URL, records = weekCash) {
  const reason = url.searchParams.get("reason");
  const found = recordsIn(url, records)
    .filter(({ movement }) => reason === null || movement.reason === reason)
    .sort((a, b) => a.movement.createdAt.localeCompare(b.movement.createdAt));
  if (url.searchParams.get("sort") === "-createdAt") found.reverse();
  const pageSize = Number(url.searchParams.get("pageSize"));
  const start = (Number(url.searchParams.get("page")) - 1) * pageSize;
  return { rows: found.slice(start, start + pageSize), total: found.length };
}

function recordsIn({ searchParams }: URL, records: CashMovementReportRow[]) {
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "";
  const outletId = searchParams.get("outletId");
  return records.filter(
    (record) =>
      from <= record.businessDate &&
      record.businessDate <= to &&
      (outletId === null || outletId === record.outletId),
  );
}

function addUp(records: CashMovementReportRow[]): number {
  return records.reduce((sum, { movement }) => sum + movement.amount, 0);
}
