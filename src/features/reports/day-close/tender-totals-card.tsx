import { useId } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Card } from "../../../components/ui/card/card.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type { TenderTotal } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";

const messages = defineMessages({
  title: {
    id: "reports.tenderTotals.title",
    defaultMessage: "Per metode pembayaran",
  },
  tender: { id: "reports.tenderTotals.tender", defaultMessage: "Metode" },
  count: { id: "reports.tenderTotals.count", defaultMessage: "Pembayaran" },
  paid: { id: "reports.tenderTotals.paid", defaultMessage: "Diterima" },
  refunded: { id: "reports.tenderTotals.refunded", defaultMessage: "Refund" },
  net: { id: "reports.tenderTotals.net", defaultMessage: "Bersih" },
  total: { id: "reports.tenderTotals.total", defaultMessage: "Total" },
});

const tenderWidth = 160;
const columns = [
  { id: "count", width: 90, padding: 16 },
  { id: "paid", width: 140, padding: 16 },
  { id: "refunded", width: 110, padding: 16 },
  { id: "net", width: 150, padding: 32 },
] as const;

type TenderTotalsCardProps = {
  /** Undefined while they load. */
  totals: TenderTotal[] | undefined;
};

/** What was paid with each tender, on a day or in a shift. */
export function TenderTotalsCard({ totals }: TenderTotalsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const lines = totals?.map((total) => ({
    ...total,
    texts: toTexts(intl, total),
  }));
  const sum = totals && toTexts(intl, addUp(totals));
  const amountColumns = columns.map(({ id, width, padding }) => {
    const amounts = lines?.map(({ texts }) => texts[id]) ?? [];
    if (sum) amounts.push(sum[id]);
    return { id, width: columnWidth(width, amounts, padding) };
  });
  const minWidth = amountColumns.reduce(
    (total, { width }) => total + width,
    tenderWidth,
  );
  return (
    <Card title={intl.formatMessage(messages.title)} titleId={titleId}>
      <Table aria-labelledby={titleId} minWidth={minWidth} isBusy={!totals}>
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.tender} />
            </TableHeaderCell>
            {amountColumns.map(({ id, width }) => (
              <TableHeaderCell key={id} align="right" width={width}>
                <FormattedMessage {...messages[id]} />
              </TableHeaderCell>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines ? (
            lines.map(({ tenderId, tenderName, texts }) => (
              <tr key={tenderId}>
                <TableCell isRowHeader>{tenderName}</TableCell>
                {renderAmounts(texts)}
              </tr>
            ))
          ) : (
            <TableSkeleton rows={5} columns={columns.length + 1} />
          )}
        </tbody>
        {sum && (
          <tfoot>
            <tr>
              <TableCell isRowHeader isTotal>
                {intl.formatMessage(messages.total)}
              </TableCell>
              {renderAmounts(sum, true)}
            </tr>
          </tfoot>
        )}
      </Table>
    </Card>
  );

  function renderAmounts(texts: AmountTexts, isTotal = false) {
    return columns.map(({ id }) => (
      <TableCell key={id} align="right" isTotal={isTotal}>
        {texts[id]}
      </TableCell>
    ));
  }
}

type Amounts = Pick<
  TenderTotal,
  "paymentCount" | "paidAmount" | "refundedAmount" | "netAmount"
>;

function addUp(totals: TenderTotal[]): Amounts {
  const sum = {
    paymentCount: 0,
    paidAmount: 0,
    refundedAmount: 0,
    netAmount: 0,
  };
  for (const total of totals) {
    sum.paymentCount += total.paymentCount;
    sum.paidAmount += total.paidAmount;
    sum.refundedAmount += total.refundedAmount;
    sum.netAmount += total.netAmount;
  }
  return sum;
}

type AmountTexts = Record<(typeof columns)[number]["id"], string>;

function toTexts(
  intl: IntlShape,
  { paymentCount, paidAmount, refundedAmount, netAmount }: Amounts,
): AmountTexts {
  return {
    count: intl.formatNumber(paymentCount),
    paid: formatRupiah(intl, paidAmount),
    refunded: formatRupiah(intl, refundedAmount),
    net: formatRupiah(intl, netAmount),
  };
}
