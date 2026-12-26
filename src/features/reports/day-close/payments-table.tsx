import type { ReactNode } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type {
  DayCloseReport,
  DayCloseTenderPayment,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatOutletTime, formatRupiah } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import styles from "./cells.module.css";
import { otherDate } from "./moments.ts";

const messages = defineMessages({
  time: { id: "reports.payments.time", defaultMessage: "Waktu" },
  receipt: { id: "reports.payments.receipt", defaultMessage: "No. struk" },
  tender: { id: "reports.payments.tender", defaultMessage: "Metode" },
  reference: {
    id: "reports.payments.reference",
    defaultMessage: "No. referensi",
  },
  noReference: {
    id: "reports.payments.noReference",
    defaultMessage: "Tidak diisi",
  },
  kind: { id: "reports.payments.kind", defaultMessage: "Jenis" },
  payment: { id: "reports.payments.payment", defaultMessage: "Pembayaran" },
  refund: { id: "reports.payments.refund", defaultMessage: "Refund" },
  amount: { id: "reports.payments.amount", defaultMessage: "Jumlah" },
});

// Without the amount, and with room for the name of a tender.
const otherWidths = 110 + 170 + 160 + 180 + 140;

type PaymentsTableProps = {
  "aria-labelledby": string;
  /** Undefined while it loads, like the payments. */
  day: DayCloseReport | undefined;
  payments: DayCloseTenderPayment[] | undefined;
  isBusy: boolean;
  /** Shown in place of the rows when there is none. */
  children: ReactNode;
};

export function PaymentsTable({
  "aria-labelledby": labelledBy,
  day,
  payments,
  isBusy,
  children,
}: PaymentsTableProps) {
  const intl = useIntl();
  const amountWidth = columnWidth(
    150,
    payments?.map((payment) => toAmount(intl, payment)) ?? [],
    32,
  );
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={otherWidths + amountWidth}
      isBusy={isBusy}
    >
      <thead>
        <tr>
          <TableHeaderCell width={110}>
            <FormattedMessage {...messages.time} />
          </TableHeaderCell>
          <TableHeaderCell width={170}>
            <FormattedMessage {...messages.receipt} />
          </TableHeaderCell>
          <TableHeaderCell>
            <FormattedMessage {...messages.tender} />
          </TableHeaderCell>
          <TableHeaderCell width={180}>
            <FormattedMessage {...messages.reference} />
          </TableHeaderCell>
          <TableHeaderCell width={140}>
            <FormattedMessage {...messages.kind} />
          </TableHeaderCell>
          <TableHeaderCell width={amountWidth} align="right">
            <FormattedMessage {...messages.amount} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {day && payments ? (
          payments.map((payment) => (
            <PaymentRow
              key={`${payment.kind} ${payment.paymentId}`}
              payment={payment}
              day={day}
            />
          ))
        ) : (
          <TableSkeleton rows={6} columns={6} />
        )}
        {day && payments?.length === 0 && (
          <TableMessage columns={6}>{children}</TableMessage>
        )}
      </tbody>
    </Table>
  );
}

type PaymentRowProps = {
  payment: DayCloseTenderPayment;
  day: DayCloseReport;
};

function PaymentRow({
  payment,
  day: { timeZone, businessDate },
}: PaymentRowProps) {
  const intl = useIntl();
  const { paidAt, receiptNumber, tenderName, referenceNumber, kind } = payment;
  return (
    <tr>
      <TableCell secondary={otherDate(intl, paidAt, timeZone, businessDate)}>
        {formatOutletTime(intl, paidAt, [{ timeZone }])}
      </TableCell>
      <TableCell isRowHeader>{receiptNumber}</TableCell>
      <TableCell>{tenderName}</TableCell>
      <TableCell>
        {referenceNumber === null ? (
          <Badge tone="warning">
            <FormattedMessage {...messages.noReference} />
          </Badge>
        ) : (
          <span className={styles.typed}>{referenceNumber}</span>
        )}
      </TableCell>
      <TableCell>
        {intl.formatMessage(
          kind === "refund" ? messages.refund : messages.payment,
        )}
      </TableCell>
      <TableCell align="right">{toAmount(intl, payment)}</TableCell>
    </tr>
  );
}

/** A refund is what went out. */
function toAmount(
  intl: IntlShape,
  { kind, amount }: DayCloseTenderPayment,
): string {
  return formatRupiah(intl, kind === "refund" ? -amount : amount);
}
