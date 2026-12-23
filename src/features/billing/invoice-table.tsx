import { type ReactNode, useId } from "react";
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
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { Invoice } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { formatBillDate, formatBillPeriod } from "./billing-dates.ts";
import { InvoiceBadge } from "./invoice-badge.tsx";
import styles from "./invoice-table.module.css";

const messages = defineMessages({
  title: { id: "billing.history.title", defaultMessage: "Riwayat tagihan" },
  number: { id: "billing.history.number", defaultMessage: "Nomor" },
  period: { id: "billing.history.period", defaultMessage: "Periode" },
  total: { id: "billing.history.total", defaultMessage: "Total" },
  status: { id: "billing.history.status", defaultMessage: "Status" },
  none: { id: "billing.history.none", defaultMessage: "Belum ada tagihan." },
  failed: {
    id: "billing.history.failed",
    defaultMessage: "Tagihan belum bisa dibuka",
  },
});
const issuedMessage = defineMessage<{ date: string }>({
  id: "billing.history.issued",
  defaultMessage: "Terbit {date}",
});

const columnCount = 4;

type InvoiceTableProps = {
  /** Undefined while they load and when they cannot be read. */
  invoices: Invoice[] | undefined;
  hasFailed: boolean;
};

/** All invoices so far. The card beside it offers the retry for both. */
export function InvoiceTable({ invoices, hasFailed }: InvoiceTableProps) {
  const titleId = useId();
  return (
    // No section: the frame of the table is a region of that name already.
    <div className={styles.block}>
      <h2 id={titleId} className={`lumio-text-title-m ${styles.title}`}>
        <FormattedMessage {...messages.title} />
      </h2>
      {/* Leaves 138 for the numbers. */}
      <Table
        aria-labelledby={titleId}
        minWidth={618}
        isBusy={!invoices && !hasFailed}
      >
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.number} />
            </TableHeaderCell>
            <TableHeaderCell width={190}>
              <FormattedMessage {...messages.period} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={140}>
              <FormattedMessage {...messages.total} />
            </TableHeaderCell>
            <TableHeaderCell width={150}>
              <FormattedMessage {...messages.status} />
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>{renderRows()}</tbody>
      </Table>
    </div>
  );

  function renderRows() {
    if (hasFailed) {
      return (
        <MessageRow>
          <FormattedMessage {...messages.failed} />
        </MessageRow>
      );
    }
    if (!invoices) return <TableSkeleton rows={3} columns={columnCount} />;
    if (invoices.length === 0) {
      return (
        <MessageRow>
          <FormattedMessage {...messages.none} />
        </MessageRow>
      );
    }
    return invoices.map((invoice) => (
      <InvoiceRow key={invoice.id} invoice={invoice} />
    ));
  }
}

function InvoiceRow({ invoice }: { invoice: Invoice }) {
  const intl = useIntl();
  const date = formatBillDate(intl, invoice.issuedAt);
  return (
    <TableRow>
      <TableCell
        isRowHeader
        secondary={intl.formatMessage(issuedMessage, { date })}
      >
        {invoice.number}
      </TableCell>
      <TableCell>
        <span className={styles.period}>{formatBillPeriod(intl, invoice)}</span>
      </TableCell>
      <TableCell align="right">{formatRupiah(intl, invoice.total)}</TableCell>
      <TableCell>
        <InvoiceBadge status={invoice.status} />
      </TableCell>
    </TableRow>
  );
}

function MessageRow({ children }: { children: ReactNode }) {
  return (
    <tr>
      <td
        colSpan={columnCount}
        className={`lumio-text-body-m ${styles.message}`}
      >
        {children}
      </td>
    </tr>
  );
}
