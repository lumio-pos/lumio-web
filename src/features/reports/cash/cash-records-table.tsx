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
} from "../../../components/ui/table/table.tsx";
import type {
  CashMovement,
  CashMovementReportRow,
  Outlet,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatShortDateTime } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import cellStyles from "../day-close/cells.module.css";
import { formatShortDate, otherDate } from "../day-close/moments.ts";
import { personName } from "../day-close/person-name.ts";
import { zoneOf } from "../transactions/outlet-zone.ts";

const messages = defineMessages({
  time: { id: "reports.cashRecords.time", defaultMessage: "Waktu" },
  outlet: { id: "reports.cashRecords.outlet", defaultMessage: "Outlet" },
  note: { id: "reports.cashRecords.note", defaultMessage: "Catatan" },
  by: { id: "reports.cashRecords.by", defaultMessage: "Oleh" },
  amount: { id: "reports.cashRecords.amount", defaultMessage: "Jumlah" },
});
const businessDateMessage = defineMessage<{ date: string }>({
  id: "reports.cashRecords.businessDate",
  defaultMessage: "Hari bisnis {date}",
});

// Wide enough for a date of another year with its zone.
const timeWidth = 200;
const outletWidth = 220;
const noteWidth = 240;
const byWidth = 160;

type CashRecordsTableProps = {
  "aria-labelledby": string;
  /** Of one page. Undefined while they load. */
  records: CashMovementReportRow[] | undefined;
  /** Other ones are on their way. */
  isBusy: boolean;
  /** All of the person, for the names and the clocks. */
  outlets: Outlet[];
  /** The records can be of several outlets. */
  hasOutletNames: boolean;
  /** Shown in place of the records when there is none. */
  children: ReactNode;
};

export function CashRecordsTable({
  "aria-labelledby": labelledBy,
  records,
  isBusy,
  outlets,
  hasOutletNames,
  children,
}: CashRecordsTableProps) {
  const intl = useIntl();
  const zones = hasOutletNames
    ? [...new Set(outlets.map(({ timeZone }) => timeZone))]
    : undefined;
  const amountWidth = columnWidth(
    150,
    records?.map(({ movement }) => toAmount(intl, movement)) ?? [],
    32,
  );
  const columnCount = hasOutletNames ? 5 : 4;
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={
        timeWidth +
        (hasOutletNames ? outletWidth : 0) +
        noteWidth +
        byWidth +
        amountWidth
      }
      isBusy={isBusy}
    >
      <thead>
        <tr>
          <TableHeaderCell width={timeWidth}>
            <FormattedMessage {...messages.time} />
          </TableHeaderCell>
          {hasOutletNames && (
            <TableHeaderCell width={outletWidth}>
              <FormattedMessage {...messages.outlet} />
            </TableHeaderCell>
          )}
          <TableHeaderCell>
            <FormattedMessage {...messages.note} />
          </TableHeaderCell>
          <TableHeaderCell width={byWidth}>
            <FormattedMessage {...messages.by} />
          </TableHeaderCell>
          <TableHeaderCell width={amountWidth} align="right">
            <FormattedMessage {...messages.amount} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {records ? (
          records.map((record) => renderRecord(record))
        ) : (
          <TableSkeleton rows={6} columns={columnCount} />
        )}
        {records?.length === 0 && (
          <TableMessage columns={columnCount}>{children}</TableMessage>
        )}
      </tbody>
    </Table>
  );

  function renderRecord({
    movement,
    outletId,
    businessDate,
  }: CashMovementReportRow) {
    const { id, createdAt, note, createdBy } = movement;
    // Undefined for one that the person has got since the list was read.
    const outlet = outlets.find((each) => each.id === outletId);
    return (
      <tr key={id}>
        <TableCell
          isRowHeader
          secondary={
            outlet && describeDate(createdAt, outlet.timeZone, businessDate)
          }
        >
          {outlet
            ? formatShortDateTime(
                intl,
                createdAt,
                zoneOf(intl, createdAt, outlet.timeZone, zones),
              )
            : "—"}
        </TableCell>
        {hasOutletNames && <TableCell>{outlet?.name ?? "—"}</TableCell>}
        <TableCell>
          <span className={cellStyles.typed}>{note || "—"}</span>
        </TableCell>
        <TableCell>{personName(intl, createdBy)}</TableCell>
        <TableCell align="right">{toAmount(intl, movement)}</TableCell>
      </tr>
    );
  }

  /** A record counts on the day of its shift, which can be the day before. */
  function describeDate(
    createdAt: string,
    timeZone: string,
    businessDate: string,
  ): string | undefined {
    return otherDate(intl, createdAt, timeZone, businessDate)
      ? intl.formatMessage(businessDateMessage, {
          date: formatShortDate(intl, businessDate, "UTC"),
        })
      : undefined;
  }
}

/** The kind gives the direction, and the amount has no sign. */
function toAmount(intl: IntlShape, { kind, amount }: CashMovement): string {
  return formatRupiah(intl, kind === "pay_in" ? amount : -amount, {
    hasSign: true,
  });
}
