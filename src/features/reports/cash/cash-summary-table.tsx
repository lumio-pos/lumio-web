import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  Table,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type { CashSummaryRow } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import type { ReportFilters } from "../report-view.ts";
import { noReason, reasonName } from "./reasons.ts";

const messages = defineMessages({
  reason: { id: "reports.cashSummary.reason", defaultMessage: "Alasan" },
  payIn: { id: "reports.cashSummary.payIn", defaultMessage: "Kas masuk" },
  payOut: { id: "reports.cashSummary.payOut", defaultMessage: "Kas keluar" },
  net: { id: "reports.cashSummary.net", defaultMessage: "Bersih" },
  open: { id: "reports.cashSummary.open", defaultMessage: "Buka" },
  total: { id: "reports.cashSummary.total", defaultMessage: "Total" },
});
const countMessage = defineMessage<{ count: number }>({
  id: "reports.cashSummary.count",
  defaultMessage: "{count, number} catatan",
});

const columns = [
  { field: "payInAmount", name: messages.payIn },
  { field: "payOutAmount", name: messages.payOut },
  { field: "netAmount", name: messages.net },
] as const;
const reasonWidth = 260;
const arrowWidth = 72;

type CashSummaryTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  rows: CashSummaryRow[] | undefined;
  /** What the records of a reason are shown for. */
  filters: ReportFilters;
  /** Shown in place of the rows when there is none. */
  children: ReactNode;
};

export function CashSummaryTable({
  "aria-labelledby": labelledBy,
  rows,
  filters,
  children,
}: CashSummaryTableProps) {
  const intl = useIntl();
  const sum = rows && rows.length > 0 ? addUp(rows) : undefined;
  const amountColumns = columns.map((column) => {
    const amounts = [...(rows ?? []), ...(sum ? [sum] : [])].map((line) =>
      formatRupiah(intl, line[column.field]),
    );
    return { ...column, width: columnWidth(160, amounts, 32) };
  });
  const minWidth = amountColumns.reduce(
    (total, { width }) => total + width,
    reasonWidth + arrowWidth,
  );
  const columnCount = columns.length + 2;
  return (
    <Table aria-labelledby={labelledBy} minWidth={minWidth} isBusy={!rows}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.reason} />
          </TableHeaderCell>
          {amountColumns.map(({ field, name, width }) => (
            <TableHeaderCell key={field} align="right" width={width}>
              <FormattedMessage {...name} />
            </TableHeaderCell>
          ))}
          <TableHeaderCell width={arrowWidth} isLabelHidden>
            <FormattedMessage {...messages.open} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {rows ? (
          rows.map((row) => {
            const reason = row.reason ?? noReason;
            return (
              <TableRow key={reason}>
                <TableLinkCell
                  to="/reports/cash"
                  search={{ ...filters, reason }}
                  secondary={formatCount(row)}
                >
                  {reasonName(intl, reason)}
                </TableLinkCell>
                {renderAmounts(row)}
                <TableArrowCell />
              </TableRow>
            );
          })
        ) : (
          <TableSkeleton rows={5} columns={columnCount} />
        )}
        {rows?.length === 0 && (
          <TableMessage columns={columnCount}>{children}</TableMessage>
        )}
      </tbody>
      {sum && (
        <tfoot>
          <tr>
            <TableCell isRowHeader isTotal secondary={formatCount(sum)}>
              {intl.formatMessage(messages.total)}
            </TableCell>
            {renderAmounts(sum, true)}
            <TableCell>{null}</TableCell>
          </tr>
        </tfoot>
      )}
    </Table>
  );

  function formatCount({ payInCount, payOutCount }: Counts): string {
    return intl.formatMessage(countMessage, {
      count: payInCount + payOutCount,
    });
  }

  function renderAmounts(amounts: Amounts, isTotal = false) {
    return columns.map(({ field }) => (
      <TableCell key={field} align="right" isTotal={isTotal}>
        {formatRupiah(intl, amounts[field])}
      </TableCell>
    ));
  }
}

type Counts = Pick<CashSummaryRow, "payInCount" | "payOutCount">;
type Amounts = Pick<CashSummaryRow, (typeof columns)[number]["field"]>;

function addUp(rows: CashSummaryRow[]): Counts & Amounts {
  const sum = {
    payInCount: 0,
    payInAmount: 0,
    payOutCount: 0,
    payOutAmount: 0,
    netAmount: 0,
  };
  for (const row of rows) {
    sum.payInCount += row.payInCount;
    sum.payInAmount += row.payInAmount;
    sum.payOutCount += row.payOutCount;
    sum.payOutAmount += row.payOutAmount;
    sum.netAmount += row.netAmount;
  }
  return sum;
}
