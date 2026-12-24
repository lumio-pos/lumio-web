import {
  defineMessage,
  defineMessages,
  type MessageDescriptor,
} from "react-intl";
import type {
  Refund,
  RefundLine,
  SaleSummary,
  Tender,
} from "../../../lib/api/generated/model/index.valibot.ts";

/** In the order of the choice, as are the lists below. */
export const tenderKinds = [
  "cash",
  "edc_card",
  "edc_qris",
  "static_qris",
  "bank_transfer",
] as const;

export const tenderKindMessages: Record<Tender["kind"], MessageDescriptor> =
  defineMessages({
    cash: { id: "reports.tenderKind.cash", defaultMessage: "Tunai" },
    edc_card: {
      id: "reports.tenderKind.edcCard",
      defaultMessage: "Kartu di mesin EDC",
    },
    edc_qris: {
      id: "reports.tenderKind.edcQris",
      defaultMessage: "QRIS di mesin EDC",
    },
    static_qris: {
      id: "reports.tenderKind.staticQris",
      defaultMessage: "QRIS statis",
    },
    bank_transfer: {
      id: "reports.tenderKind.bankTransfer",
      defaultMessage: "Transfer bank",
    },
  });

export const saleStatuses = ["paid", "partially_refunded", "refunded"] as const;

export const statusMessages: Record<SaleSummary["status"], MessageDescriptor> =
  defineMessages({
    paid: { id: "reports.saleStatus.paid", defaultMessage: "Lunas" },
    partially_refunded: {
      id: "reports.saleStatus.partiallyRefunded",
      defaultMessage: "Refund sebagian",
    },
    refunded: {
      id: "reports.saleStatus.refunded",
      defaultMessage: "Direfund",
    },
  });

/** In place of the status, or above a receipt. */
export const checkMessage = defineMessage({
  id: "reports.saleStatus.check",
  defaultMessage: "Perlu dicek",
});

/** What is odd about a sale that has to be checked. */
export const flagMessages: Record<
  SaleSummary["flags"][number],
  MessageDescriptor
> = defineMessages({
  totals_mismatch: {
    id: "reports.saleFlag.totalsMismatch",
    defaultMessage: "total tidak cocok",
  },
  receipt_number_reused: {
    id: "reports.saleFlag.receiptNumberReused",
    defaultMessage: "nomor struk dipakai dua kali",
  },
  staff_lacked_permission: {
    id: "reports.saleFlag.staffLackedPermission",
    defaultMessage: "kasir tidak punya izin",
  },
  clock_out_of_range: {
    id: "reports.saleFlag.clockOutOfRange",
    defaultMessage: "jam tablet tidak cocok",
  },
  unknown_reference: {
    id: "reports.saleFlag.unknownReference",
    defaultMessage: "data tidak dikenal",
  },
});

export const orderMessage = defineMessage<{ number: string }>({
  id: "reports.transactions.order",
  defaultMessage: "Pesanan {number}",
});

export const refundReasons = [
  "customer_returned",
  "wrong_item",
  "quality_issue",
  "cashier_error",
  "other",
] as const;

export const reasonMessages: Record<Refund["reason"], MessageDescriptor> =
  defineMessages({
    customer_returned: {
      id: "reports.refund.reason.customerReturned",
      defaultMessage: "Pelanggan mengembalikan",
    },
    wrong_item: {
      id: "reports.refund.reason.wrongItem",
      defaultMessage: "Item salah",
    },
    quality_issue: {
      id: "reports.refund.reason.qualityIssue",
      defaultMessage: "Kualitas buruk",
    },
    cashier_error: {
      id: "reports.refund.reason.cashierError",
      defaultMessage: "Salah input kasir",
    },
    other: { id: "reports.refund.reason.other", defaultMessage: "Lainnya" },
  });

export const stockActions = ["waste", "return_to_stock"] as const;

export const stockActionMessages: Record<
  RefundLine["stockAction"],
  MessageDescriptor
> = defineMessages({
  waste: {
    id: "reports.refund.stock.waste",
    defaultMessage: "Buang, sudah dibuat",
  },
  return_to_stock: {
    id: "reports.refund.stock.returned",
    defaultMessage: "Kembali ke stok",
  },
});
