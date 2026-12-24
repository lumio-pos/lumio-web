import {
  BankIcon,
  CreditCardIcon,
  type Icon,
  MoneyIcon,
  QrCodeIcon,
} from "@phosphor-icons/react";
import { defineMessages, type MessageDescriptor } from "react-intl";
import type { Tender } from "../../lib/api/generated/model/index.valibot.ts";

const names = defineMessages({
  cash: { id: "settings.tenderKind.cash", defaultMessage: "Tunai" },
  edc_card: {
    id: "settings.tenderKind.edcCard",
    defaultMessage: "Kartu di mesin EDC",
  },
  edc_qris: {
    id: "settings.tenderKind.edcQris",
    defaultMessage: "QRIS di mesin EDC",
  },
  static_qris: {
    id: "settings.tenderKind.staticQris",
    defaultMessage: "QRIS statis",
  },
  bank_transfer: {
    id: "settings.tenderKind.bankTransfer",
    defaultMessage: "Transfer bank",
  },
});

export const tenderKinds: Record<
  Tender["kind"],
  { icon: Icon; name: MessageDescriptor }
> = {
  cash: { icon: MoneyIcon, name: names.cash },
  edc_card: { icon: CreditCardIcon, name: names.edc_card },
  edc_qris: { icon: QrCodeIcon, name: names.edc_qris },
  static_qris: { icon: QrCodeIcon, name: names.static_qris },
  bank_transfer: { icon: BankIcon, name: names.bank_transfer },
};
