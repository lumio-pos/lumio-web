import { FormattedMessage, useIntl } from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import type { RefundSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { checkMessage, describeFlag } from "./labels.ts";
import styles from "./refund-flags.module.css";

/** Why the owner should look at a refund. It has at least one flag. */
export function RefundFlags({ flags }: Pick<RefundSummary, "flags">) {
  const intl = useIntl();
  return (
    <div className={styles.check}>
      <Badge tone="warning">
        <FormattedMessage {...checkMessage} />
      </Badge>
      {intl.formatList(flags.map((flag) => describeFlag(intl, flag)))}
    </div>
  );
}
