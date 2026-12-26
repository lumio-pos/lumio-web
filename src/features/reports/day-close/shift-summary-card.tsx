import { defineMessages, useIntl } from "react-intl";
import { Card } from "../../../components/ui/card/card.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { ShiftReport } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { Amount, AmountList } from "../amount-list.tsx";
import { personName } from "./person-name.ts";

const messages = defineMessages({
  title: { id: "reports.shiftSummary.title", defaultMessage: "Ringkasan" },
  sales: { id: "reports.shiftSummary.sales", defaultMessage: "Transaksi" },
  discount: { id: "reports.shiftSummary.discount", defaultMessage: "Diskon" },
  tax: { id: "reports.shiftSummary.tax", defaultMessage: "PBJT" },
  openedBy: {
    id: "reports.shiftSummary.openedBy",
    defaultMessage: "Dibuka oleh",
  },
  closedBy: {
    id: "reports.shiftSummary.closedBy",
    defaultMessage: "Ditutup oleh",
  },
  reason: { id: "reports.shiftSummary.reason", defaultMessage: "Alasan" },
});

type ShiftSummaryCardProps = {
  /** Undefined while it loads. */
  report: ShiftReport | undefined;
};

export function ShiftSummaryCard({ report }: ShiftSummaryCardProps) {
  const intl = useIntl();
  const bar = <SkeletonBar width={90} />;
  const closedBy = report?.shift.closedBy;
  return (
    <Card title={intl.formatMessage(messages.title)}>
      <AmountList spacing="loose" isBusy={!report}>
        <Amount label={intl.formatMessage(messages.sales)}>
          {report ? intl.formatNumber(report.salesCount) : bar}
        </Amount>
        <Amount label={intl.formatMessage(messages.discount)}>
          {report ? formatRupiah(intl, report.discountAmount) : bar}
        </Amount>
        <Amount label={intl.formatMessage(messages.tax)}>
          {report ? formatRupiah(intl, report.taxAmount) : bar}
        </Amount>
        <Amount label={intl.formatMessage(messages.openedBy)}>
          {report ? personName(intl, report.shift.openedBy) : bar}
        </Amount>
        <Amount label={intl.formatMessage(messages.closedBy)}>
          {closedBy === undefined && bar}
          {closedBy === null && "—"}
          {closedBy && personName(intl, closedBy)}
        </Amount>
        {report?.shift.forceCloseNote && (
          <Amount label={intl.formatMessage(messages.reason)} isText>
            {report.shift.forceCloseNote}
          </Amount>
        )}
      </AmountList>
    </Card>
  );
}
