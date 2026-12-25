import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  type MenuAction,
  RowMenu,
} from "../../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type { Expense } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatDate, formatRupiah } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import { kindMessages } from "./expense-input.ts";

const messages = defineMessages({
  kind: { id: "reports.expenses.table.kind", defaultMessage: "Jenis" },
  date: { id: "reports.expenses.table.date", defaultMessage: "Tanggal" },
  place: { id: "reports.expenses.table.place", defaultMessage: "Untuk" },
  note: { id: "reports.expenses.table.note", defaultMessage: "Catatan" },
  amount: { id: "reports.expenses.table.amount", defaultMessage: "Jumlah" },
  actions: { id: "reports.expenses.table.actions", defaultMessage: "Aksi" },
});
const nameMessage = defineMessage<{ kind: string; date: string }>({
  id: "reports.expenses.table.name",
  defaultMessage: "{kind}, {date}",
});

const columns = 6;

type ExpensesTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  expenses: Expense[] | undefined;
  /** The rows are those of the page or the filter before. */
  isBusy: boolean;
  toPlaceName: (outletId: string | null) => string | undefined;
  toActions: (expense: Expense) => MenuAction[];
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function ExpensesTable({
  "aria-labelledby": labelledBy,
  expenses,
  isBusy,
  toPlaceName,
  toActions,
  children,
}: ExpensesTableProps) {
  const intl = useIntl();
  const amountWidth = columnWidth(
    150,
    expenses?.map(({ amount }) => formatRupiah(intl, amount)) ?? [],
  );
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={750 + amountWidth}
      isBusy={isBusy}
    >
      <thead>
        <tr>
          <TableHeaderCell width={136}>
            <FormattedMessage {...messages.date} />
          </TableHeaderCell>
          <TableHeaderCell width={180}>
            <FormattedMessage {...messages.kind} />
          </TableHeaderCell>
          <TableHeaderCell>
            <FormattedMessage {...messages.note} />
          </TableHeaderCell>
          <TableHeaderCell width={200}>
            <FormattedMessage {...messages.place} />
          </TableHeaderCell>
          <TableHeaderCell width={amountWidth} align="right">
            <FormattedMessage {...messages.amount} />
          </TableHeaderCell>
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.actions} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {!expenses && <TableSkeleton rows={6} columns={columns} />}
        {expenses?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
        {expenses?.map(renderRow)}
      </tbody>
    </Table>
  );

  function renderRow(expense: Expense) {
    const kind = intl.formatMessage(kindMessages[expense.kind]);
    const date = formatDate(intl, expense.businessDate);
    return (
      <tr key={expense.id}>
        <TableCell>{date}</TableCell>
        <TableCell isRowHeader>{kind}</TableCell>
        <TableCell isWrapped>{expense.note ?? "–"}</TableCell>
        <TableCell>{toPlaceName(expense.outletId)}</TableCell>
        <TableCell align="right">
          {formatRupiah(intl, expense.amount)}
        </TableCell>
        <TableActionCell>
          <RowMenu
            name={intl.formatMessage(nameMessage, { kind, date })}
            actions={toActions(expense)}
          />
        </TableActionCell>
      </tr>
    );
  }
}
