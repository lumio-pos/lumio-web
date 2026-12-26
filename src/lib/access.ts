import { defineMessages, type IntlShape } from "react-intl";
import type { Session } from "./api/generated/model/index.valibot.ts";
import { suspendedSince } from "./suspension.ts";

const messages = defineMessages({
  payInvoice: {
    id: "app.readOnly.payInvoice",
    defaultMessage: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  askOwner: {
    id: "app.readOnly.askOwner",
    defaultMessage: "Minta pemilik membayar langganan.",
  },
  contactLumio: {
    id: "app.readOnly.contactLumio",
    defaultMessage:
      "Usahamu dihentikan oleh Lumio. Hubungi Lumio untuk mengubah data.",
  },
  askOwnerToContact: {
    id: "app.readOnly.askOwnerToContact",
    defaultMessage: "Minta pemilik menghubungi Lumio.",
  },
});

/**
 * Why nobody can change data now. Undefined while the subscription allows it.
 * A role that cannot open the invoices is sent to the owner.
 */
export function readOnlyReason(
  intl: IntlShape,
  { permissions, subscriptionStatus }: Session,
): string | undefined {
  if (subscriptionStatus.sellingAllowed) return undefined;
  const canViewBills = permissions.includes("billing.view");
  if (suspendedSince(subscriptionStatus) !== null) {
    return intl.formatMessage(
      canViewBills ? messages.contactLumio : messages.askOwnerToContact,
    );
  }
  return intl.formatMessage(
    canViewBills ? messages.payInvoice : messages.askOwner,
  );
}
