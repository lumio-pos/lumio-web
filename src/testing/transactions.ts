import type {
  Refund,
  RefundLine,
  Sale,
  SaleLineDetail,
  SaleTender,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro } from "./outlets.ts";
import { staff } from "./staff.ts";

const id = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b${end}`;

/** Who sold, in every sample of this file. */
export const cashier = staff({ id: id("0102"), name: "Sari Lestari" });
export const till = { id: id("0202"), name: "Kasir B" };
export const saleShiftId = id("0302");

/** A line whose price holds the tax of 10%, without a discount or a refund. */
export function saleLine(
  position: number,
  itemName: string,
  quantity: number,
  amount: number,
  changes: Partial<SaleLineDetail> = {},
): SaleLineDetail {
  return {
    id: id(`100${position}`),
    position,
    itemId: id(`200${position}`),
    itemName,
    barcode: null,
    recipeVersionId: null,
    quantity,
    listUnitPrice: amount / quantity,
    modifiers: [],
    note: null,
    taxRatePercent: "10",
    lineAmount: amount,
    discounts: [],
    netAmount: amount,
    totalAmount: amount,
    costAmount: null,
    refundedQuantity: 0,
    refundedAmount: 0,
    ...changes,
  };
}

const modifier = (name: string, priceDelta: number) => ({
  modifierId: name,
  modifierGroupId: "Pilihan",
  name,
  priceDelta,
  ingredientDeltas: [],
});

export const coffee = saleLine(1, "Es Kopi Susu Gula Aren", 2, 54_000, {
  listUnitPrice: 22_000,
  modifiers: [modifier("Large", 5_000), modifier("Kurang manis", 0)],
});
export const croissant = saleLine(
  2,
  "Croissant Cokelat Almond dengan Taburan Gula Halus",
  1,
  28_000,
);

export const cash = {
  tenderId: id("0401"),
  kind: "cash",
  name: "Tunai",
} as const;
export const card = {
  tenderId: id("0402"),
  kind: "edc_card",
  name: "Kartu di mesin EDC",
} as const;
export const transfer = {
  tenderId: id("0403"),
  kind: "bank_transfer",
  name: "Transfer bank",
} as const;

const paid = (
  tender: Pick<SaleTender, "tenderId" | "kind" | "name">,
  amount: number,
  changes: Partial<SaleTender> = {},
): SaleTender => ({ id: id("0501"), ...tender, amount, ...changes });

/**
 * The receipt that the design draws, before its first refund. The amounts of
 * the whole follow from the lines, unless the changes say something else.
 */
export function sale(changes: Partial<Sale> = {}): Sale {
  const { lines = [coffee, croissant] } = changes;
  const sum = (key: "lineAmount" | "netAmount" | "totalAmount") =>
    lines.reduce((total, line) => total + line[key], 0);
  const totalAmount = sum("totalAmount");
  const taxAmount = Math.round(totalAmount / 11);
  return {
    id: id("0470"),
    outletId: bintaro.id,
    deviceId: till.id,
    shiftId: saleShiftId,
    staffId: cashier.id,
    businessDate: "2026-12-19",
    soldAt: "2026-12-19T12:42:00.000Z",
    receivedAt: "2026-12-19T14:40:00.000Z",
    orderNumber: "38",
    receiptNumber: "BTR-B-000470",
    orderNote: null,
    status: "paid",
    flags: [],
    lines,
    isTaxInclusive: true,
    taxes: [
      {
        taxType: "pbjt",
        ratePercent: "10",
        baseAmount: totalAmount - taxAmount,
        amount: taxAmount,
      },
    ],
    itemsAmount: sum("lineAmount"),
    discountAmount: sum("lineAmount") - sum("netAmount"),
    taxAmount,
    totalAmount,
    tenders: [paid(card, totalAmount, { referenceNumber: "771140" })],
    changeAmount: 0,
    refunds: [],
    ...changes,
  };
}

/** One refund, of the lines as they are given. */
export function refund(
  lines: RefundLine[],
  changes: Partial<Refund> = {},
): Refund {
  const totalAmount = lines.reduce((total, { amount }) => total + amount, 0);
  return {
    id: id("0601"),
    saleId: id("0470"),
    outletId: bintaro.id,
    businessDate: "2026-12-19",
    createdAt: "2026-12-19T12:58:00.000Z",
    staffId: staff().id,
    staffName: staff().name,
    deviceId: null,
    shiftId: null,
    tenderId: card.tenderId,
    tenderName: card.name,
    kind: card.kind,
    referenceNumber: "771188",
    reason: "quality_issue",
    note: null,
    lines,
    totalAmount,
    taxAmount: Math.round(totalAmount / 11),
    ...changes,
  };
}
