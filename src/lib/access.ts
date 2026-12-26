import { defineMessages, type IntlShape } from "react-intl";
import type { Session } from "./api/generated/model/index.valibot.ts";

const messages = defineMessages({
  payInvoice: {
    id: "app.readOnly.payInvoice",
    defaultMessage: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  askOwner: {
    id: "app.readOnly.askOwner",
    defaultMessage: "Minta pemilik membayar langganan.",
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
  return intl.formatMessage(
    permissions.includes("billing.view")
      ? messages.payInvoice
      : messages.askOwner,
  );
}
