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
import type {
  CashMovement,
  ShiftReport,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatTime } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import styles from "./cards.module.css";
import cellStyles from "./cells.module.css";
import { otherDate } from "./moments.ts";
import { personName } from "./person-name.ts";

const messages = defineMessages({
  title: {
    id: "reports.cashMovements.title",
    defaultMessage: "Kas masuk dan keluar",
  },
  time: { id: "reports.cashMovements.time", defaultMessage: "Waktu" },
  kind: { id: "reports.cashMovements.kind", defaultMessage: "Jenis" },
  note: { id: "reports.cashMovements.note", defaultMessage: "Catatan" },
  by: { id: "reports.cashMovements.by", defaultMessage: "Oleh" },
  amount: { id: "reports.cashMovements.amount", defaultMessage: "Jumlah" },
  noneYet: {
    id: "reports.cashMovements.noneYet",
    defaultMessage: "Belum ada kas masuk atau keluar sampai sinkron terakhir.",
  },
  none: {
    id: "reports.cashMovements.none",
    defaultMessage: "Tidak ada kas masuk atau keluar.",
  },
});
const kindMessages = defineMessages({
  pay_in: {
    id: "reports.cashMovements.payIn",
    defaultMessage: "Kas masuk",
  },
  pay_out: {
    id: "reports.cashMovements.payOut",
    defaultMessage: "Kas keluar",
  },
  cash_refund: {
    id: "reports.cashMovements.cashRefund",
    defaultMessage: "Refund tunai",
  },
});

// Without the amount. The note takes what is left.
const otherWidths = 100 + 140 + 150 + 150;

type CashMovementsCardProps = {
  /** Undefined while it loads. */
  report: ShiftReport | undefined;
};

/** What went into the drawer and out of it beside the sales. */
export function CashMovementsCard({ report }: CashMovementsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const movements = report?.cashMovements;
  const amountWidth = columnWidth(
    130,
    movements?.map((movement) => toAmount(intl, movement)) ?? [],
    32,
  );
  return (
    <Card title={intl.formatMessage(messages.title)} titleId={titleId}>
      {movements?.length === 0 ? (
        <p className={`lumio-text-body-m ${styles.note}`}>
          <FormattedMessage
            {...(report?.shift.status === "open"
              ? messages.noneYet
              : messages.none)}
          />
        </p>
      ) : (
        <Table
          aria-labelledby={titleId}
          minWidth={otherWidths + amountWidth}
          isBusy={!movements}
        >
          <thead>
            <tr>
              <TableHeaderCell width={100}>
                <FormattedMessage {...messages.time} />
              </TableHeaderCell>
              <TableHeaderCell width={140}>
                <FormattedMessage {...messages.kind} />
              </TableHeaderCell>
              <TableHeaderCell>
                <FormattedMessage {...messages.note} />
              </TableHeaderCell>
              <TableHeaderCell width={150}>
                <FormattedMessage {...messages.by} />
              </TableHeaderCell>
              <TableHeaderCell width={amountWidth} align="right">
                <FormattedMessage {...messages.amount} />
              </TableHeaderCell>
            </tr>
          </thead>
          <tbody>
            {report ? (
              report.cashMovements.map((movement) => (
                <MovementRow
                  key={movement.id}
                  movement={movement}
                  report={report}
                />
              ))
            ) : (
              <TableSkeleton rows={1} columns={5} />
            )}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

type MovementRowProps = { movement: CashMovement; report: ShiftReport };

function MovementRow({
  movement,
  report: { shift, timeZone },
}: MovementRowProps) {
  const intl = useIntl();
  const { createdAt, kind, note, createdBy } = movement;
  return (
    <tr>
      <TableCell
        isRowHeader
        secondary={otherDate(intl, createdAt, timeZone, shift.businessDate)}
      >
        {formatTime(intl, createdAt, { timeZone })}
      </TableCell>
      <TableCell>{intl.formatMessage(kindMessages[kind])}</TableCell>
      <TableCell>
        <span className={cellStyles.typed}>{note || "—"}</span>
      </TableCell>
      <TableCell>{personName(intl, createdBy)}</TableCell>
      <TableCell align="right">{toAmount(intl, movement)}</TableCell>
    </tr>
  );
}

/** The kind gives the direction, and the amount has no sign. */
function toAmount(intl: IntlShape, { kind, amount }: CashMovement): string {
  return formatRupiah(intl, kind === "pay_in" ? amount : -amount, {
    hasSign: true,
  });
}
