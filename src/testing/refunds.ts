import type { RefundSummary } from "../lib/api/generated/model/index.valibot.ts";
import { denpasar } from "./outlets.ts";
import {
  card,
  cash,
  cashier,
  otherCashier,
  refund,
  saturdaySales,
  transfer,
} from "./transactions.ts";

/** A refund in the list, by the end of its id and its UTC time. */
export function refundSummary(
  number: string,
  time: string,
  { tender = card, ...changes }: Partial<RefundSummary> & RefundTender = {},
): RefundSummary {
  return refund([], {
    id: `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7c${number}`,
    createdAt: `2026-12-19T${time}:00.000Z`,
    totalAmount: 28_000,
    tenderId: tender.tenderId,
    tenderName: tender.name,
    kind: tender.kind,
    ...changes,
  });
}

type RefundTender = { tender?: typeof card | typeof cash | typeof transfer };

/** Of two outlets, the newest first. The last one is of the Friday. */
export const weekRefunds: RefundSummary[] = [
  refundSummary("0605", "16:30", {
    outletId: denpasar.id,
    businessDate: "2026-12-20",
    staffName: otherCashier.name,
    reason: "customer_returned",
    totalAmount: 125_000,
    tender: transfer,
  }),
  refundSummary("0604", "14:10", {
    staffName: cashier.name,
    reason: "cashier_error",
    totalAmount: 57_000,
    tender: cash,
    flags: ["quantity_exceeded", "totals_mismatch"],
  }),
  refundSummary("0603", "12:58"),
  refundSummary("0602", "08:03", {
    saleId: saturdaySales[6].id,
    staffName: otherCashier.name,
    reason: "wrong_item",
    totalAmount: 0,
    tender: cash,
  }),
  refundSummary("0601", "05:20", {
    createdAt: "2026-12-18T05:20:00.000Z",
    businessDate: "2026-12-18",
    reason: "other",
    totalAmount: 18_000,
    tender: cash,
  }),
];

/** What the API answers to the address of a request. */
export function refundsFor(
  { searchParams }: URL,
  refunds: RefundSummary[] = weekRefunds,
) {
  const get = (name: string) => searchParams.get(name);
  const isAsked = (name: string, value: string) =>
    [null, value].includes(get(name));
  const found = refunds.filter(
    ({ businessDate, outletId, reason, kind }) =>
      businessDate >= (get("businessDateFrom") ?? "") &&
      businessDate <= (get("businessDateTo") ?? "9999") &&
      isAsked("outletId", outletId) &&
      isAsked("reason", reason) &&
      isAsked("tenderKind", kind),
  );
  const start = Number(get("cursor") ?? 0);
  const end = start + Number(get("limit"));
  const hasMore = found.length > end;
  return {
    rows: found.slice(start, end),
    meta: { hasMore, ...(hasMore && { nextCursor: String(end) }) },
  };
}
