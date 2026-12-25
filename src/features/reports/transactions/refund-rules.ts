import type {
  Item,
  Sale,
  SaleLineDetail,
} from "../../../lib/api/generated/model/index.valibot.ts";

/** How many units of the line can still be paid back. */
export function quantityLeft({
  quantity,
  refundedQuantity,
}: SaleLineDetail): number {
  return Math.max(0, quantity - refundedQuantity);
}

/** What a line stands for. The amount and the fee are the two of a service. */
export type LinePart = "goods" | "amount" | "fee";

/** What the item of each service was sold as. Without the unknown ones. */
export type SaleKinds = Partial<Record<string, Item["saleKind"]>>;

export type LineToRefund = {
  line: SaleLineDetail;
  part: LinePart;
  /** How many units can be paid back here. */
  left: number;
  /** Why none of the units that are left can be paid back here. */
  refusal: "cashWithdrawal" | "unknownService" | null;
};

/** The lines of the receipt in its order, with what can be done with each. */
export function refundLines(
  { lines }: Sale,
  saleKinds: SaleKinds,
): LineToRefund[] {
  return lines.map((line, index) => {
    const part = linePart(line, lines[index - 1]);
    const left = quantityLeft(line);
    const refusal =
      part === "goods" || left === 0
        ? null
        : serviceRefusal(saleKinds[line.itemId]);
    return { line, part, left: refusal ? 0 : left, refusal };
  });
}

/** The till sends the fee of a service directly after its amount. */
function linePart(
  { isPassThrough, itemId }: SaleLineDetail,
  before: SaleLineDetail | undefined,
): LinePart {
  if (isPassThrough) return "amount";
  return before?.isPassThrough && before.itemId === itemId ? "fee" : "goods";
}

/**
 * A cash withdrawal also changes the cash in the drawer, and only the till
 * records that. The receipt does not tell it from another service, so one whose
 * item does not say what it is stays with the till too.
 */
function serviceRefusal(
  saleKind: Item["saleKind"] | undefined,
): LineToRefund["refusal"] {
  if (saleKind === "pass_through") return null;
  return saleKind === "cash_withdrawal" ? "cashWithdrawal" : "unknownService";
}

/**
 * What the API pays back for so many of the units that are left, to the rupiah:
 * the total of the line times all units paid back by then over the units sold,
 * rounded half up, less what was paid back before. So the last unit takes the
 * rest, and the parts never add up to more than the line.
 */
export function refundAmount(line: SaleLineDetail, quantity: number): number {
  const sold = BigInt(line.quantity);
  const refunded = BigInt(line.refundedQuantity + quantity);
  // A till can send a line below zero, and nothing is paid back for it.
  const total = BigInt(Math.max(0, line.totalAmount));
  // Whole numbers of any size. The product can have more digits than a number
  // keeps.
  const due = (2n * total * refunded + sold) / (2n * sold);
  return Number(due) - line.refundedAmount;
}

/** What the receipt can still pay back. */
export function refundableAmount({ lines }: Sale): number {
  return lines
    .map((line) => ({ line, left: quantityLeft(line) }))
    .filter(({ left }) => left > 0)
    .reduce((sum, { line, left }) => sum + refundAmount(line, left), 0);
}

/**
 * The tax inside the amounts paid back for the lines. The contract does not say
 * how the API rounds it, so it can be a rupiah off. The amounts are exact.
 */
export function includedTax(
  { isTaxInclusive }: Sale,
  refunded: { line: SaleLineDetail; amount: number }[],
): number {
  const shares = refunded
    // Nothing is paid back for a free line, and its total cannot divide.
    .filter(({ amount }) => amount > 0)
    .map(({ line, amount }) => {
      const { taxRatePercent, totalAmount, netAmount } = line;
      if (!isTaxInclusive) {
        return (amount * (totalAmount - netAmount)) / totalAmount;
      }
      const rate = Number(taxRatePercent ?? 0);
      return (amount * rate) / (100 + rate);
    });
  return Math.round(shares.reduce((sum, share) => sum + share, 0));
}

/**
 * The id of the next refund of the receipt. It follows from the receipt and the
 * number of its refunds, so the same refund sent again has the same id, and the
 * API pays it once: after an answer that got lost, from a drawer that was closed
 * and opened again, and from another tab. As soon as it is stored, the next
 * refund has another one.
 */
export function nextRefundId({ id, refunds }: Sale): string {
  const number = (refunds.length + 1).toString(16).padStart(8, "0");
  // The number takes the place of the first digits, which only tell when the
  // sale was made. Version 8 is the one for ids of an own making.
  return `${number}${id.slice(8, 14)}8${id.slice(15)}`;
}
