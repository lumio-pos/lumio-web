import { FormattedMessage } from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import type { SaleSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { checkMessage, statusMessages } from "./labels.ts";

/** Whether a sale was paid back. */
export function SaleStatus({ status }: Pick<SaleSummary, "status">) {
  return (
    <Badge tone={status === "paid" ? "success" : "neutral"}>
      <FormattedMessage {...statusMessages[status]} />
    </Badge>
  );
}

/** For a list: a sale that has to be checked says so in place of its status. */
export function SaleBadge({
  status,
  flags,
}: Pick<SaleSummary, "status" | "flags">) {
  if (flags.length === 0) return <SaleStatus status={status} />;
  return (
    <Badge tone="warning">
      <FormattedMessage {...checkMessage} />
    </Badge>
  );
}
