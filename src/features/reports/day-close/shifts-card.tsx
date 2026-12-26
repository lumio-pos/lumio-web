import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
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
import { columnWidth } from "../column-width.ts";
import styles from "./cards.module.css";
import { personName } from "./person-name.ts";
import {
  formatDifference,
  formatHours,
  sayOtherCloseDate,
  ShiftBadge,
  shiftColumns,
} from "./shift-cells.tsx";

const messages = defineMessages({
  title: { id: "reports.shifts.title", defaultMessage: "Shift" },
  none: {
    id: "reports.shifts.none",
    defaultMessage: "Tidak ada shift di hari ini.",
  },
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
    difference: formatDifference(intl, shift.cashDifference),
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
                <FormattedMessage {...shiftColumns.openedBy} />
              </TableHeaderCell>
              <TableHeaderCell width={150}>
                <FormattedMessage {...shiftColumns.hours} />
              </TableHeaderCell>
              <TableHeaderCell width={differenceWidth} align="right">
                <FormattedMessage {...shiftColumns.difference} />
              </TableHeaderCell>
              <TableHeaderCell width={120}>
                <FormattedMessage {...shiftColumns.status} />
              </TableHeaderCell>
              {hasLinks && (
                <TableHeaderCell width={72} isLabelHidden>
                  <FormattedMessage {...shiftColumns.toShift} />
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
            {formatHours(intl, shift, { timeZone: day.timeZone })}
          </TableCell>
          <TableCell align="right">{difference}</TableCell>
          <TableCell>
            <ShiftBadge status={shift.status} />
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

  /** After the end of the day, the hours alone would tell of one night. */
  function sayWhenClosedLate(
    shift: Shift,
    { timeZone, businessDayEndsAt }: DayCloseReport,
  ): string | undefined {
    const isLate =
      shift.closedAt !== null &&
      Date.parse(shift.closedAt) >= Date.parse(businessDayEndsAt);
    return isLate ? sayOtherCloseDate(intl, shift, timeZone) : undefined;
  }
}
