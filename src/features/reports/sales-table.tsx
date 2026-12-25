import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { formatRupiah, formatWeekdayDate } from "../../lib/format.ts";
import { columnWidth } from "./column-width.ts";
import {
  type GrossProfit,
  noProfit,
  profitNames,
  roundProfit,
} from "./gross-profit.ts";
import {
  figureNames,
  netAmount,
  type SalesDay,
  type SalesFigures,
} from "./sales-summary.ts";

const messages = defineMessages({
  date: { id: "reports.sales.date", defaultMessage: "Hari bisnis" },
  today: {
    id: "reports.sales.today",
    defaultMessage: "Hari ini, masih berjalan",
  },
});
const totalMessage = defineMessage<{ days: number }>({
  id: "reports.sales.total",
  defaultMessage: "Total {days, number} hari",
});

// With these widths the table fits a window of 1280.
const salesColumns = [
  { id: "count", width: 90, padding: 16 },
  { id: "gross", width: 160, padding: 16 },
  { id: "discount", width: 130, padding: 16 },
  { id: "refund", width: 120, padding: 16 },
  { id: "tax", width: 130, padding: 16 },
  { id: "net", width: 170, padding: 32 },
] as const;
// Only where there is something to show. In a small window the table then
// scrolls.
const uncostedColumn = { id: "uncosted", width: 140, padding: 16 } as const;
const profitColumns = [
  { id: "cost", width: 140, padding: 16 },
  { id: "profit", width: 150, padding: 32 },
] as const;
const passThroughColumn = {
  id: "passThrough",
  width: 150,
  padding: 32,
} as const;
const dateWidth = 144;

type SalesTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  days: SalesDay[] | undefined;
  /** What the outlets call today. The figures of these dates still change. */
  todays: string[];
  /** Of all the days, as the API added them up. */
  total: SalesFigures | undefined;
  /** Of all the days. Undefined for a role that does not see costs. */
  totalProfit: GrossProfit | undefined;
  /** Shown in place of the days when there is no sale on any. */
  children: ReactNode;
};

export function SalesTable({
  "aria-labelledby": labelledBy,
  days,
  todays,
  total,
  totalProfit,
  children,
}: SalesTableProps) {
  const intl = useIntl();
  const hasPassThrough = days?.some(
    ({ figures }) => figures.passThroughAmount !== 0,
  );
  // Also for a total of zero, which a later refund can bring about.
  const hasUncosted = [totalProfit, ...(days ?? []).map((day) => day.profit)]
    // A day without a sale has no profit.
    .some((profit) => profit !== undefined && profit.uncosted !== 0);
  const columns = [
    ...salesColumns,
    ...(hasUncosted ? [uncostedColumn] : []),
    ...(totalProfit ? profitColumns : []),
    ...(hasPassThrough ? [passThroughColumn] : []),
  ];
  const rows = days?.map(({ date, figures, profit }) => ({
    date,
    texts: toTexts(intl, figures, profit),
  }));
  const totalTexts = total && toTexts(intl, total, totalProfit);
  // A day below zero can have more digits than the total.
  const lines = rows?.map(({ texts }) => texts) ?? [];
  if (totalTexts) lines.push(totalTexts);
  const figureColumns = columns.map(({ id, width, padding }) => ({
    id,
    width: columnWidth(
      width,
      lines.map((texts) => texts[id]),
      padding,
    ),
  }));
  const minWidth = figureColumns.reduce(
    (sum, { width }) => sum + width,
    dateWidth,
  );
  return (
    <Table aria-labelledby={labelledBy} minWidth={minWidth} isBusy={!rows}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.date} />
          </TableHeaderCell>
          {figureColumns.map(({ id, width }) => (
            <TableHeaderCell key={id} align="right" width={width}>
              <FormattedMessage {...columnNames[id]} />
            </TableHeaderCell>
          ))}
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
      {rows && totalTexts && rows.length > 0 && (
        <tfoot>
          <tr>
            <TableCell isRowHeader isTotal>
              {intl.formatMessage(totalMessage, { days: rows.length })}
            </TableCell>
            {renderFigures(totalTexts, true)}
          </tr>
        </tfoot>
      )}
    </Table>
  );

  function renderBody() {
    if (!rows) return <TableSkeleton rows={6} columns={columns.length + 1} />;
    if (rows.length === 0) {
      return (
        <TableMessage columns={columns.length + 1}>{children}</TableMessage>
      );
    }
    return rows.map(({ date, texts }) => (
      <tr key={date}>
        <TableCell
          isRowHeader
          secondary={
            todays.includes(date) && intl.formatMessage(messages.today)
          }
        >
          {formatWeekdayDate(intl, date)}
        </TableCell>
        {renderFigures(texts)}
      </tr>
    ));
  }

  function renderFigures(texts: FigureTexts, isTotal = false) {
    return columns.map(({ id }) => (
      <TableCell key={id} align="right" isTotal={isTotal}>
        {texts[id]}
      </TableCell>
    ));
  }
}

const columnNames = { ...figureNames, ...profitNames };

type FigureTexts = Record<keyof typeof columnNames, string>;

function toTexts(
  intl: IntlShape,
  figures: SalesFigures,
  profit: GrossProfit = noProfit,
): FigureTexts {
  const { uncosted, cost, profit: gross } = roundProfit(profit);
  return {
    count: intl.formatNumber(figures.salesCount),
    gross: formatRupiah(intl, figures.totalAmount),
    discount: formatRupiah(intl, figures.discountAmount),
    refund: formatRupiah(intl, figures.refundAmount),
    tax: formatRupiah(intl, figures.taxAmount),
    net: formatRupiah(intl, netAmount(figures)),
    uncosted: formatRupiah(intl, uncosted),
    cost: formatRupiah(intl, cost),
    profit: formatRupiah(intl, gross),
    passThrough: formatRupiah(intl, figures.passThroughAmount),
  };
}
