import {
  defineMessage,
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import type { CashMovementReason } from "../../../lib/api/generated/model/index.valibot.ts";

/** Stands in the address for the records without a reason. */
export const noReason = "none";

const reasonMessages: Record<CashMovementReason, MessageDescriptor> =
  defineMessages({
    stock_purchase: {
      id: "reports.cashReasons.stockPurchase",
      defaultMessage: "Belanja stok",
    },
    expense: {
      id: "reports.cashReasons.expense",
      defaultMessage: "Biaya toko",
    },
    bank_deposit: {
      id: "reports.cashReasons.bankDeposit",
      defaultMessage: "Setor ke bank",
    },
    owner_withdrawal: {
      id: "reports.cashReasons.ownerWithdrawal",
      defaultMessage: "Diambil pemilik",
    },
    float_added: {
      id: "reports.cashReasons.floatAdded",
      defaultMessage: "Tambah uang kembalian",
    },
    cash_withdrawal: {
      id: "reports.cashReasons.cashWithdrawal",
      defaultMessage: "Tarik tunai",
    },
    other: { id: "reports.cashReasons.other", defaultMessage: "Lainnya" },
  });
const noReasonMessage = defineMessage({
  id: "reports.cashReasons.none",
  defaultMessage: "Tanpa alasan",
});
const newReasonMessage = defineMessage<{ reason: string }>({
  id: "reports.cashReasons.new",
  defaultMessage: "Alasan baru ({reason})",
});

/**
 * Takes the word of the API or of the address. A newer API can have a reason
 * that has no name here, and its own word tells it from another new one.
 */
export function reasonName(intl: IntlShape, reason: string): string {
  if (reason === noReason) return intl.formatMessage(noReasonMessage);
  return isKnown(reason)
    ? intl.formatMessage(reasonMessages[reason])
    : intl.formatMessage(newReasonMessage, { reason });
}

function isKnown(reason: string): reason is CashMovementReason {
  return Object.hasOwn(reasonMessages, reason);
}
