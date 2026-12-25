import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import { formatRupiah, formatWeekdayDate } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import type { ProfitDay, ProfitFigures } from "./profit.ts";

export const figureNames = defineMessages({
  sales: {
    id: "reports.profit.sales",
    defaultMessage: "Penjualan tanpa PBJT",
  },
  uncosted: {
    id: "reports.profit.uncosted",
    defaultMessage: "Tanpa data modal",
  },
  cost: { id: "reports.profit.cost", defaultMessage: "Modal barang" },
  gross: { id: "reports.profit.gross", defaultMessage: "Laba kotor" },
  drawer: { id: "reports.profit.drawer", defaultMessage: "Biaya dari laci" },
  entered: { id: "reports.profit.entered", defaultMessage: "Biaya toko" },
  net: { id: "reports.profit.net", defaultMessage: "Laba bersih" },
});
const messages = defineMessages({
  date: { id: "reports.profit.date", defaultMessage: "Hari bisnis" },
  today: {
    id: "reports.profit.today",
    defaultMessage: "Hari ini, masih berjalan",
  },
});
const totalMessage = defineMessage<{ days: number }>({
  id: "reports.profit.total",
  defaultMessage: "Total {days, number} hari",
});

// With these widths millions fit a window of 1280 when every cost is known.
const allColumns = [
  { id: "sales", width: 144, padding: 16 },
  { id: "uncosted", width: 136, padding: 16 },
  { id: "cost", width: 112, padding: 16 },
  { id: "gross", width: 112, padding: 16 },
  { id: "drawer", width: 112, padding: 16 },
  { id: "entered", width: 112, padding: 16 },
  { id: "net", width: 128, padding: 32 },
] as const;
const dateWidth = 144;

type ProfitTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  days: ProfitDay[] | undefined;
  /** What the outlets call today. The figures of these dates still change. */
  todays: string[];
  /** Of all the days, as the API added them up. */
  total: ProfitFigures | undefined;
  /** Shown in place of the days when nothing happened on any. */
  children: ReactNode;
};

export function ProfitTable({
  "aria-labelledby": labelledBy,
  days,
  todays,
  total,
  children,
}: ProfitTableProps) {
  const intl = useIntl();
  const lines = days?.map(({ figures }) => figures) ?? [];
  if (total) lines.push(total);
  // Also for a total of zero, which a later refund can bring about.
  const hasUncosted = lines.some(({ uncosted }) => uncosted !== 0);
  const columns = allColumns
    .filter(({ id }) => id !== "uncosted" || hasUncosted)
    .map(({ id, width, padding }) => ({
      id,
      width: columnWidth(
        width,
        lines.map((figures) => formatRupiah(intl, figures[id])),
        padding,
      ),
    }));
  const minWidth = columns.reduce((sum, { width }) => sum + width, dateWidth);
  return (
    <Table aria-labelledby={labelledBy} minWidth={minWidth} isBusy={!days}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.date} />
          </TableHeaderCell>
          {columns.map(({ id, width }) => (
            <TableHeaderCell key={id} align="right" width={width}>
              <FormattedMessage {...figureNames[id]} />
            </TableHeaderCell>
          ))}
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
      {days && total && days.length > 0 && (
        <tfoot>
          <tr>
            <TableCell isRowHeader isTotal>
              {intl.formatMessage(totalMessage, { days: days.length })}
            </TableCell>
            {renderFigures(total, true)}
          </tr>
        </tfoot>
      )}
    </Table>
  );

  function renderBody() {
    if (!days) return <TableSkeleton rows={6} columns={columns.length + 1} />;
    if (days.length === 0) {
      return (
        <TableMessage columns={columns.length + 1}>{children}</TableMessage>
      );
    }
    return days.map(({ date, figures }) => (
      <tr key={date}>
        <TableCell
          isRowHeader
          secondary={
            todays.includes(date) && intl.formatMessage(messages.today)
          }
        >
          {formatWeekdayDate(intl, date)}
        </TableCell>
        {renderFigures(figures)}
      </tr>
    ));
  }

  function renderFigures(figures: ProfitFigures, isTotal = false) {
    return columns.map(({ id }) => (
      <TableCell key={id} align="right" isTotal={isTotal}>
        {formatRupiah(intl, figures[id])}
      </TableCell>
    ));
  }
}
