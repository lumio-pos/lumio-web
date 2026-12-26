import type {
  Refund,
  RefundLine,
  Sale,
  SaleLineDetail,
  SaleSummary,
  SaleTender,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro } from "./outlets.ts";
import { openShift } from "./shifts.ts";
import { staff } from "./staff.ts";
import { tender } from "./tenders.ts";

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
    isPassThrough: false,
    ...changes,
  };
}

export const modifier = (name: string, priceDelta: number) => ({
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

/** The two lines of a service, as a till sends them: the amount and its fee. */
export function serviceLines(
  position: number,
  itemName: string,
  amount: number,
  fee: number,
): [SaleLineDetail, SaleLineDetail] {
  const service = { itemId: id(`200${position}`), taxRatePercent: null };
  return [
    saleLine(position, itemName, 1, amount, {
      ...service,
      isPassThrough: true,
    }),
    saleLine(position + 1, itemName, 1, fee, service),
  ];
}

export const topUp = serviceLines(3, "Isi saldo", 100_000, 2_500);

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
const edcQris = {
  tenderId: id("0404"),
  kind: "edc_qris",
  name: "QRIS di mesin EDC",
} as const;
const staticQris = {
  tenderId: id("0405"),
  kind: "static_qris",
  name: "QRIS statis",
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
    staffName: cashier.name,
    deviceName: till.name,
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
    flags: [],
    ...changes,
  };
}

/** What the outlet of the sale accepts. */
export const outletTenders = [cash, card, transfer].map(
  ({ tenderId, kind, name }) => tender(tenderId, { kind, name }),
);

/** The shift that the sale belongs to, still open. */
export const saleShift = openShift(bintaro, {
  id: saleShiftId,
  deviceId: till.id,
  deviceName: till.name,
  openedBy: { id: cashier.id, name: cashier.name },
});

/** A sale in the list, by the end of its receipt number and its UTC time. */
export function saleSummary(
  number: string,
  time: string,
  { tender = card, ...changes }: Partial<SaleSummary> & SummaryTender = {},
): SaleSummary {
  const { totalAmount = 82_000 } = changes;
  return {
    id: id(number),
    outletId: bintaro.id,
    deviceId: till.id,
    shiftId: saleShiftId,
    staffId: cashier.id,
    staffName: cashier.name,
    deviceName: till.name,
    businessDate: "2026-12-19",
    soldAt: `2026-12-19T${time}:00.000Z`,
    orderNumber: number,
    receiptNumber: `BTR-B-00${number}`,
    status: "paid",
    flags: [],
    discountAmount: 0,
    taxAmount: Math.round(totalAmount / 11),
    totalAmount,
    tenders: [{ ...tender, amount: totalAmount }],
    ...changes,
  };
}

type SummaryTender = {
  tender?: Pick<SaleTender, "tenderId" | "kind" | "name">;
};

/** From before the days that the home page shows. */
export const earlierSale = saleSummary("0007", "05:12", {
  businessDate: "2026-12-05",
  soldAt: "2026-12-05T05:12:00.000Z",
});

export const otherCashier = staff({ id: id("0101"), name: "Budi Santoso" });
export const otherTill = { id: id("0201"), name: "Kasir A" };

/** The sales that the design lists, the newest first. */
export const saturdaySales: SaleSummary[] = [
  saleSummary("0486", "14:32", {
    orderNumber: "51",
    totalAmount: 44_000,
    tender: edcQris,
  }),
  saleSummary("0481", "14:05", { orderNumber: "49", totalAmount: 68_000 }),
  saleSummary("0477", "13:47", {
    orderNumber: "46",
    totalAmount: 26_000,
    tender: staticQris,
  }),
  saleSummary("0472", "13:12", {
    orderNumber: "44",
    totalAmount: 57_000,
    tender: cash,
    flags: ["totals_mismatch"],
  }),
  saleSummary("0470", "12:42", {
    orderNumber: "38",
    status: "partially_refunded",
  }),
  saleSummary("0455", "11:12", {
    orderNumber: "30",
    totalAmount: 96_000,
    tender: transfer,
  }),
  saleSummary("0402", "07:51", {
    orderNumber: "22",
    receiptNumber: "BTR-A-000402",
    staffId: otherCashier.id,
    staffName: otherCashier.name,
    deviceId: otherTill.id,
    deviceName: otherTill.name,
    status: "refunded",
    totalAmount: 64_000,
    tenders: [
      { ...cash, amount: 40_000 },
      { ...staticQris, amount: 24_000 },
    ],
  }),
];
