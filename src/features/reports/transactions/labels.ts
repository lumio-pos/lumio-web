import {
  defineMessage,
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import type {
  Refund,
  RefundLine,
  SaleSummary,
  Tender,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { newReasonMessage } from "../new-reason.ts";
import type { LinePart } from "./refund-rules.ts";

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

type Flag = (SaleSummary | Refund)["flags"][number];

const flagMessages: Record<Flag, MessageDescriptor> = defineMessages({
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
  quantity_exceeded: {
    id: "reports.refundFlag.quantityExceeded",
    defaultMessage: "jumlah item melebihi sisanya",
  },
});
const otherFlagMessage = defineMessage({
  id: "reports.saleFlag.other",
  defaultMessage: "masalah lain",
});

/** What is odd about a sale or a refund that has to be checked. */
export function describeFlag(intl: IntlShape, flag: Flag): string {
  // A newer API can add a flag.
  if (!Object.hasOwn(flagMessages, flag)) {
    return intl.formatMessage(otherFlagMessage);
  }
  return intl.formatMessage(flagMessages[flag]);
}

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

/** A newer API can have a reason that has no name here. */
export function describeReason(
  intl: IntlShape,
  reason: Refund["reason"],
): string {
  return Object.hasOwn(reasonMessages, reason)
    ? intl.formatMessage(reasonMessages[reason])
    : intl.formatMessage(newReasonMessage, { reason });
}

/** The columns of a table of refunds. */
export const refundColumns = defineMessages({
  time: { id: "reports.receipt.refunds.time", defaultMessage: "Waktu" },
  tender: {
    id: "reports.receipt.refunds.tender",
    defaultMessage: "Dibayar lewat",
  },
  reason: { id: "reports.receipt.refunds.reason", defaultMessage: "Alasan" },
  by: { id: "reports.receipt.refunds.by", defaultMessage: "Oleh" },
  amount: { id: "reports.receipt.refunds.amount", defaultMessage: "Jumlah" },
});

export const stockActions = ["waste", "return_to_stock"] as const;

type StockQuestion = Record<
  "label" | "placeholder" | "missing" | RefundLine["stockAction"],
  MessageDescriptor
>;

/** What the API calls the stock is the money for a service. */
export const stockQuestions: Record<LinePart, StockQuestion> = {
  goods: defineMessages({
    label: { id: "reports.refund.lines.stock", defaultMessage: "Stok" },
    placeholder: {
      id: "reports.refund.lines.chooseStock",
      defaultMessage: "Pilih stoknya",
    },
    missing: {
      id: "reports.refund.input.noStockAction",
      defaultMessage: "Pilih stoknya.",
    },
    waste: {
      id: "reports.refund.stock.waste",
      defaultMessage: "Buang, sudah dibuat",
    },
    return_to_stock: {
      id: "reports.refund.stock.returned",
      defaultMessage: "Kembali ke stok",
    },
  }),
  amount: defineMessages({
    label: {
      id: "reports.refund.amount.label",
      defaultMessage: "Uang titipan",
    },
    placeholder: {
      id: "reports.refund.amount.choose",
      defaultMessage: "Pilih ke mana uangnya",
    },
    missing: {
      id: "reports.refund.amount.missing",
      defaultMessage: "Pilih ke mana uangnya.",
    },
    waste: {
      id: "reports.refund.amount.gone",
      defaultMessage: "Sudah hilang",
    },
    return_to_stock: {
      id: "reports.refund.amount.returned",
      defaultMessage: "Kembali ke toko",
    },
  }),
  fee: defineMessages({
    label: {
      id: "reports.refund.fee.label",
      defaultMessage: "Potongan supplier",
    },
    placeholder: {
      id: "reports.refund.fee.choose",
      defaultMessage: "Pilih potongannya",
    },
    missing: {
      id: "reports.refund.fee.missing",
      defaultMessage: "Pilih potongannya.",
    },
    waste: {
      id: "reports.refund.fee.charged",
      defaultMessage: "Tetap kena",
    },
    return_to_stock: {
      id: "reports.refund.fee.notCharged",
      defaultMessage: "Tidak ada",
    },
  }),
};
