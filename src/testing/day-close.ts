import type {
  DayCloseReport,
  DayCloseSummary,
  DayCloseTenderPayment,
  Shift,
  ShiftReport,
  TenderTotal,
} from "../lib/api/generated/model/index.valibot.ts";
import { bintaro } from "./outlets.ts";

export const saturday = "2026-12-19";

const id = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b${end}`;
const budi = { id: id("8b01"), name: "Budi Santoso" };
const sari = { id: id("8b02"), name: "Sari Lestari" };
const kasirA = { deviceId: id("8d10"), deviceName: "Kasir A" };
const kasirB = { deviceId: id("8d11"), deviceName: "Kasir B" };

const tenders = {
  cash: { tenderId: id("8f30"), tenderName: "Tunai" },
  edc_qris: { tenderId: id("8f31"), tenderName: "QRIS di mesin EDC" },
  edc_card: { tenderId: id("8f32"), tenderName: "Kartu di mesin EDC" },
  static_qris: { tenderId: id("8f33"), tenderName: "QRIS statis" },
  bank_transfer: { tenderId: id("8f34"), tenderName: "Transfer bank" },
};

export function tenderTotal(
  kind: TenderTotal["kind"],
  paymentCount: number,
  paidAmount: number,
  refundedAmount = 0,
): TenderTotal {
  return {
    ...tenders[kind],
    kind,
    paymentCount,
    paidAmount,
    refundedAmount,
    netAmount: paidAmount - refundedAmount,
  };
}

/** A shift of Budi that was closed on the till, short of 20.000. */
export const budisShift: Shift = {
  ...kasirA,
  id: id("8e10"),
  outletId: bintaro.id,
  status: "closed",
  businessDate: saturday,
  openedAt: "2026-12-19T00:02:00.000Z",
  openReceivedAt: "2026-12-19T00:02:00.000Z",
  openedBy: budi,
  openingFloat: 250_000,
  expectedCash: 870_000,
  closedAt: "2026-12-19T08:10:00.000Z",
  closeReceivedAt: "2026-12-19T08:10:00.000Z",
  closedBy: budi,
  closeSource: "device",
  forceCloseNote: null,
  countedCash: 850_000,
  cashDifference: -20_000,
  flags: [],
};

/** A shift of Sari that nobody closed. */
export const sarisShift: Shift = {
  ...budisShift,
  ...kasirB,
  id: id("8e11"),
  status: "open",
  openedAt: "2026-12-19T08:05:00.000Z",
  openReceivedAt: "2026-12-19T08:05:00.000Z",
  openedBy: sari,
  expectedCash: 835_000,
  closedAt: null,
  closeReceivedAt: null,
  closedBy: null,
  closeSource: null,
  countedCash: null,
  cashDifference: null,
};

const cardOnTheDay = tenderTotal("edc_card", 9, 356_000, 28_000);

/** Saturday 19 December in Bintaro, as the design draws it. */
export function dayClose(
  changes: Partial<DayCloseReport> = {},
): DayCloseReport {
  return {
    outletId: bintaro.id,
    businessDate: saturday,
    timeZone: "Asia/Jakarta",
    businessDayStartsAt: "2026-12-18T17:00:00.000Z",
    businessDayEndsAt: "2026-12-19T17:00:00.000Z",
    generatedAt: "2026-12-20T07:32:00.000Z",
    isComplete: false,
    tenderTotals: [
      tenderTotal("cash", 41, 1_240_000),
      tenderTotal("edc_qris", 28, 812_000),
      cardOnTheDay,
      tenderTotal("static_qris", 6, 148_000),
      tenderTotal("bank_transfer", 1, 96_000),
    ],
    cash: {
      openingFloat: 500_000,
      breakdown: {
        cashSales: 1_240_000,
        cashRefunds: 0,
        payIns: 0,
        payOuts: 35_000,
      },
      expectedCash: 1_705_000,
      countedCash: null,
      cashDifference: null,
    },
    shifts: [budisShift, sarisShift],
    devices: [
      {
        ...kasirA,
        lastSyncAt: "2026-12-19T17:15:00.000Z",
        hasOpenShift: false,
        mayHavePendingSales: false,
      },
      {
        ...kasirB,
        lastSyncAt: "2026-12-19T14:40:00.000Z",
        hasOpenShift: true,
        mayHavePendingSales: true,
      },
    ],
    nonCashPaymentCount: 45,
    quarantinedOperationCount: 0,
    unknownShiftOperationCount: 0,
    ...changes,
  };
}

function summary(
  businessDate: string,
  cash: number,
  nonCash: number,
  cashDifference: number | null,
  changes: Partial<DayCloseSummary> = {},
): DayCloseSummary {
  return {
    businessDate,
    isComplete: true,
    openShiftCount: 0,
    pendingDeviceCount: 0,
    pendingDeviceNames: [],
    cashDifference,
    tenderTotals: [
      tenderTotal("cash", 40, cash),
      tenderTotal("edc_qris", 20, nonCash - 100_000),
      tenderTotal("edc_card", 3, 128_000, 28_000),
    ],
    ...changes,
  };
}

/** The week of the design in Bintaro, the latest day first. */
export const weekSummaries: DayCloseSummary[] = [
  summary("2026-12-20", 520_000, 600_000, null, {
    isComplete: false,
    openShiftCount: 1,
    pendingDeviceCount: 2,
    pendingDeviceNames: [kasirA.deviceName, kasirB.deviceName],
  }),
  summary(saturday, 1_240_000, 1_384_000, null, {
    isComplete: false,
    openShiftCount: 1,
    pendingDeviceCount: 1,
    pendingDeviceNames: [kasirB.deviceName],
  }),
  summary("2026-12-18", 1_050_000, 1_260_000, 0),
  summary("2026-12-17", 905_000, 1_080_000, 5_000),
  summary("2026-12-16", 990_000, 1_150_000, -12_000),
  summary("2026-12-15", 830_000, 1_040_000, 0),
  summary("2026-12-14", 925_000, 1_080_000, 0),
];

/** What the API answers to an address of the list. */
export function summariesFor({ searchParams }: URL): DayCloseSummary[] {
  const from = searchParams.get("businessDateFrom") ?? "";
  const to = searchParams.get("businessDateTo") ?? "";
  return weekSummaries.filter(
    ({ businessDate }) => from <= businessDate && businessDate <= to,
  );
}

function payment(
  time: string,
  receiptNumber: string,
  kind: TenderTotal["kind"],
  referenceNumber: string | null,
  amount: number,
  changes: Partial<DayCloseTenderPayment> = {},
): DayCloseTenderPayment {
  const { deviceId } = kasirB;
  return {
    ...tenders[kind],
    kind: "sale_payment",
    paymentId: id(receiptNumber.slice(-4)),
    saleId: id(receiptNumber.slice(-4)),
    receiptNumber,
    shiftId: sarisShift.id,
    deviceId,
    amount,
    referenceNumber,
    paidAt: `${saturday}T${time}:00.000+07:00`,
    ...changes,
  };
}

/** The first non-cash payments of the day, the latest first. */
export const nonCashPayments: DayCloseTenderPayment[] = [
  payment("21:32", "BTR-B-000486", "edc_qris", "204918", 44_000),
  payment("21:05", "BTR-B-000481", "edc_card", "771203", 68_000),
  payment("20:47", "BTR-B-000477", "static_qris", null, 26_000),
  payment("19:58", "BTR-B-000470", "edc_card", "771188", 28_000, {
    kind: "refund",
  }),
  payment("18:12", "BTR-B-000455", "bank_transfer", "BCA 1912-883", 96_000),
  payment("17:40", "BTR-B-000449", "edc_qris", "204771", 22_000),
  payment("16:21", "BTR-B-000438", "static_qris", "551902", 30_000),
];

/** What the API answers to an address of the list. */
export function nonCashPaymentsFor({
  searchParams,
}: URL): DayCloseTenderPayment[] {
  const matches = (name: string, value: string) =>
    (searchParams.get(name) ?? value) === value;
  return nonCashPayments.filter(
    ({ tenderId, referenceNumber }) =>
      matches("tenderId", tenderId) &&
      matches("referenceNumber", referenceNumber ?? "") &&
      matches("hasReference", String(referenceNumber !== null)),
  );
}

/** The report of the shift of Budi. */
export function shiftReport(changes: Partial<ShiftReport> = {}): ShiftReport {
  return {
    shift: budisShift,
    cashBreakdown: {
      cashSales: 655_000,
      cashRefunds: 0,
      payIns: 0,
      payOuts: 35_000,
    },
    tenderTotals: [
      tenderTotal("cash", 23, 655_000),
      tenderTotal("edc_qris", 11, 318_000),
      tenderTotal("edc_card", 4, 164_000),
      tenderTotal("static_qris", 3, 70_000),
    ],
    outletName: bintaro.name,
    timeZone: bintaro.timeZone,
    salesCount: 41,
    totalAmount: 1_207_000,
    discountAmount: 22_000,
    taxAmount: 109_700,
    passThroughAmount: 0,
    cashMovements: [
      {
        id: id("8c10"),
        shiftId: budisShift.id,
        kind: "pay_out",
        amount: 35_000,
        note: "Beli es batu 2 karung",
        reason: "expense",
        createdBy: budi,
        createdAt: "2026-12-19T04:20:00.000Z",
        receivedAt: "2026-12-19T04:20:00.000Z",
      },
    ],
    generatedAt: "2026-12-20T07:32:00.000Z",
    ...changes,
  };
}

/** The report of the shift of Sari, which is still open. */
export function openShiftReport(
  changes: Partial<ShiftReport> = {},
): ShiftReport {
  return shiftReport({
    shift: sarisShift,
    cashBreakdown: {
      cashSales: 585_000,
      cashRefunds: 0,
      payIns: 0,
      payOuts: 0,
    },
    tenderTotals: [
      tenderTotal("cash", 18, 585_000),
      tenderTotal("edc_qris", 17, 494_000),
      tenderTotal("edc_card", 5, 192_000, 28_000),
      tenderTotal("static_qris", 3, 78_000),
    ],
    salesCount: 43,
    totalAmount: 1_349_000,
    discountAmount: 41_000,
    taxAmount: 120_100,
    cashMovements: [],
    ...changes,
  });
}
