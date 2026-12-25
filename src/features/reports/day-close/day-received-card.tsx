import type { UseQueryResult } from "@tanstack/react-query";
import { defineMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../../components/layout/load-failed.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import type { SalesSummaryReport } from "../../../lib/api/generated/model/index.valibot.ts";
import { hasFailed } from "../../../lib/query-state.ts";
import { ReceivedCard, titleMessage } from "./received-card.tsx";

const failedMessage = defineMessage({
  id: "reports.received.failed",
  defaultMessage: "Penjualan hari ini belum bisa dibuka",
});

type DayReceivedCardProps = {
  /** Of this day and outlet. The report of the day itself has no sales. */
  sales: UseQueryResult<SalesSummaryReport>;
  onRetry: () => void;
};

export function DayReceivedCard({ sales, onRetry }: DayReceivedCardProps) {
  const intl = useIntl();
  if (hasFailed(sales)) {
    return (
      <Card title={intl.formatMessage(titleMessage)}>
        <LoadFailed
          title={intl.formatMessage(failedMessage)}
          isRetrying={sales.isFetching}
          onRetry={onRetry}
        />
      </Card>
    );
  }
  if (!sales.data) return null;
  const { totalAmount, passThroughAmount } = sales.data.grandTotals;
  return (
    <ReceivedCard
      grossAmount={totalAmount}
      passThroughAmount={passThroughAmount}
    />
  );
}
