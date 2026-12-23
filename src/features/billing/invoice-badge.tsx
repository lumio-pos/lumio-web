import { defineMessages, FormattedMessage } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import type { Invoice } from "../../lib/api/generated/model/index.valibot.ts";

const statuses = defineMessages({
  open: { id: "billing.invoice.open", defaultMessage: "Belum dibayar" },
  paid: { id: "billing.invoice.paid", defaultMessage: "Lunas" },
});

export function InvoiceBadge({ status }: Pick<Invoice, "status">) {
  return (
    <Badge tone={status === "paid" ? "success" : "warning"}>
      <FormattedMessage {...statuses[status]} />
    </Badge>
  );
}
