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
/** Only for a shop with services. In a small window the table then scrolls. */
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
  /** Shown in place of the days when there is no sale on any. */
  children: ReactNode;
};

export function SalesTable({
  "aria-labelledby": labelledBy,
  days,
  todays,
  total,
  children,
}: SalesTableProps) {
  const intl = useIntl();
  const hasPassThrough = days?.some(
    ({ figures }) => figures.passThroughAmount !== 0,
  );
  const columns = hasPassThrough
    ? [...salesColumns, passThroughColumn]
    : salesColumns;
  const rows = days?.map(({ date, figures }) => ({
    date,
    texts: toTexts(intl, figures),
  }));
  const totalTexts = total && toTexts(intl, total);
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
              <FormattedMessage {...figureNames[id]} />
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

type FigureTexts = Record<
  (typeof salesColumns)[number]["id"] | "passThrough",
  string
>;

function toTexts(intl: IntlShape, figures: SalesFigures): FigureTexts {
  return {
    count: intl.formatNumber(figures.salesCount),
    gross: formatRupiah(intl, figures.totalAmount),
    discount: formatRupiah(intl, figures.discountAmount),
    refund: formatRupiah(intl, figures.refundAmount),
    tax: formatRupiah(intl, figures.taxAmount),
    net: formatRupiah(intl, netAmount(figures)),
    passThrough: formatRupiah(intl, figures.passThroughAmount),
  };
}
