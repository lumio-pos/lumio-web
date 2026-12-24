import { type ReactNode, useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { RowMenu } from "../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { Invoice } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { opensRecord } from "../../lib/record-in-address.ts";
import { formatBillDate, formatBillPeriod } from "./billing-dates.ts";
import { InvoiceBadge } from "./invoice-badge.tsx";
import styles from "./invoice-table.module.css";

const messages = defineMessages({
  title: { id: "billing.history.title", defaultMessage: "Riwayat tagihan" },
  number: { id: "billing.history.number", defaultMessage: "Nomor" },
  period: { id: "billing.history.period", defaultMessage: "Periode" },
  total: { id: "billing.history.total", defaultMessage: "Total" },
  status: { id: "billing.history.status", defaultMessage: "Status" },
  actions: { id: "billing.history.actions", defaultMessage: "Aksi" },
  view: { id: "billing.history.view", defaultMessage: "Lihat tagihan" },
  print: { id: "billing.history.print", defaultMessage: "Cetak" },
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

const columnCount = 5;

type InvoiceTableProps = {
  /** Undefined while they load and when they cannot be read. */
  invoices: Invoice[] | undefined;
  hasFailed: boolean;
  onPrint: (invoice: Invoice) => void;
};

/** All invoices so far. The card beside it offers the retry for both. */
export function InvoiceTable({
  invoices,
  hasFailed,
  onPrint,
}: InvoiceTableProps) {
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
        minWidth={690}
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
            <TableHeaderCell width={72} isLabelHidden>
              <FormattedMessage {...messages.actions} />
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
      <InvoiceRow
        key={invoice.id}
        invoice={invoice}
        onPrint={() => onPrint(invoice)}
      />
    ));
  }
}

type InvoiceRowProps = { invoice: Invoice; onPrint: () => void };

function InvoiceRow({ invoice, onPrint }: InvoiceRowProps) {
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
      <TableActionCell>
        <RowMenu
          name={invoice.number}
          actions={[
            {
              id: "view",
              label: intl.formatMessage(messages.view),
              link: {
                to: "/billing",
                search: { invoiceId: invoice.id },
                ...opensRecord,
              },
            },
            {
              id: "print",
              label: intl.formatMessage(messages.print),
              onAction: onPrint,
            },
          ]}
        />
      </TableActionCell>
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
