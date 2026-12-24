import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import {
  Table,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableRow,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type {
  DayCloseReport,
  Shift,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatTime } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import styles from "./cards.module.css";
import { otherDate } from "./moments.ts";
import { personName } from "./person-name.ts";

const messages = defineMessages({
  title: { id: "reports.shifts.title", defaultMessage: "Shift" },
  openedBy: { id: "reports.shifts.openedBy", defaultMessage: "Dibuka oleh" },
  hours: { id: "reports.shifts.hours", defaultMessage: "Jam" },
  difference: {
    id: "reports.shifts.difference",
    defaultMessage: "Selisih kas",
  },
  status: { id: "reports.shifts.status", defaultMessage: "Status" },
  open: { id: "reports.shifts.open", defaultMessage: "Buka" },
  closed: { id: "reports.shifts.closed", defaultMessage: "Ditutup" },
  toShift: { id: "reports.shifts.toShift", defaultMessage: "Buka" },
  none: {
    id: "reports.shifts.none",
    defaultMessage: "Tidak ada shift di hari ini.",
  },
});
const sinceMessage = defineMessage<{ time: string }>({
  id: "reports.shifts.since",
  defaultMessage: "Sejak {time}",
});
const closedOnMessage = defineMessage<{ date: string }>({
  id: "reports.shifts.closedOn",
  defaultMessage: "Ditutup {date}",
});

type ShiftsCardProps = {
  /** Undefined while it loads. */
  day: DayCloseReport | undefined;
  /** The role may open a shift. */
  hasLinks: boolean;
};

/** The shifts that were opened on a day. */
export function ShiftsCard({ day, hasLinks }: ShiftsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const rows = day?.shifts.map((shift) => ({
    shift,
    difference:
      shift.cashDifference === null
        ? "—"
        : formatRupiah(intl, shift.cashDifference, { hasSign: true }),
  }));
  const differenceWidth = columnWidth(
    120,
    rows?.map(({ difference }) => difference) ?? [],
  );
  return (
    <Card title={intl.formatMessage(messages.title)} titleId={titleId}>
      {rows?.length === 0 ? (
        <p className={`lumio-text-body-m ${styles.note}`}>
          <FormattedMessage {...messages.none} />
        </p>
      ) : (
        <Table
          aria-labelledby={titleId}
          minWidth={150 + 150 + differenceWidth + 120 + (hasLinks ? 72 : 0)}
          isBusy={!rows}
        >
          <thead>
            <tr>
              <TableHeaderCell>
                <FormattedMessage {...messages.openedBy} />
              </TableHeaderCell>
              <TableHeaderCell width={150}>
                <FormattedMessage {...messages.hours} />
              </TableHeaderCell>
              <TableHeaderCell width={differenceWidth} align="right">
                <FormattedMessage {...messages.difference} />
              </TableHeaderCell>
              <TableHeaderCell width={120}>
                <FormattedMessage {...messages.status} />
              </TableHeaderCell>
              {hasLinks && (
                <TableHeaderCell width={72} isLabelHidden>
                  <FormattedMessage {...messages.toShift} />
                </TableHeaderCell>
              )}
            </tr>
          </thead>
          <tbody>{renderBody()}</tbody>
        </Table>
      )}
    </Card>
  );

  function renderBody() {
    if (!day || !rows) {
      return <TableSkeleton rows={2} columns={hasLinks ? 5 : 4} />;
    }
    return rows.map(({ shift, difference }) => {
      const name = personName(intl, shift.openedBy);
      const cells = (
        <>
          <TableCell secondary={sayWhenClosedLate(shift, day)}>
            {formatHours(shift, day)}
          </TableCell>
          <TableCell align="right">{difference}</TableCell>
          <TableCell>
            {shift.status === "open" ? (
              <Badge tone="warning">
                <FormattedMessage {...messages.open} />
              </Badge>
            ) : (
              <Badge tone="neutral">
                <FormattedMessage {...messages.closed} />
              </Badge>
            )}
          </TableCell>
        </>
      );
      return hasLinks ? (
        <TableRow key={shift.id}>
          <TableLinkCell
            to="/reports/shifts/$shiftId"
            params={{ shiftId: shift.id }}
            secondary={shift.deviceName}
          >
            {name}
          </TableLinkCell>
          {cells}
          <TableArrowCell />
        </TableRow>
      ) : (
        <tr key={shift.id}>
          <TableCell isRowHeader secondary={shift.deviceName}>
            {name}
          </TableCell>
          {cells}
        </tr>
      );
    });
  }

  /** Joined by hand: a range of Intl adds both dates past midnight. */
  function formatHours(
    { openedAt, closedAt }: Shift,
    { timeZone }: DayCloseReport,
  ): string {
    const from = formatTime(intl, openedAt, { timeZone });
    return closedAt === null
      ? intl.formatMessage(sinceMessage, { time: from })
      : `${from}–${formatTime(intl, closedAt, { timeZone })}`;
  }

  /** After the end of the day, the hours alone would tell of one night. */
  function sayWhenClosedLate(
    { closedAt }: Shift,
    { timeZone, businessDate, businessDayEndsAt }: DayCloseReport,
  ): string | undefined {
    if (
      closedAt === null ||
      Date.parse(closedAt) < Date.parse(businessDayEndsAt)
    ) {
      return undefined;
    }
    const date = otherDate(intl, closedAt, timeZone, businessDate);
    return date && intl.formatMessage(closedOnMessage, { date });
  }
}
