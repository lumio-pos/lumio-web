import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import {
  Table,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type {
  Outlet,
  Shift,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatWeekdayDate } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import { personName } from "../day-close/person-name.ts";
import {
  formatDifference,
  formatHours,
  sayOtherCloseDate,
  ShiftBadge,
  shiftColumns,
} from "../day-close/shift-cells.tsx";
import { zoneOf } from "../transactions/outlet-zone.ts";

const messages = defineMessages({
  date: { id: "reports.shiftList.date", defaultMessage: "Hari bisnis" },
});

const columnCount = 6;
const openedByWidth = 280;
const dateWidth = 144;
// Wide enough for the zone.
const hoursWidth = 170;
const statusWidth = 120;
const arrowWidth = 72;

type ShiftsTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  shifts: Shift[] | undefined;
  /** Other ones are on their way. */
  isBusy: boolean;
  /** All of the person, for the names and the clocks. */
  outlets: Outlet[];
  /** The shifts can be of several outlets. */
  hasOutletNames: boolean;
  /** Shown in place of the rows when there is no shift. */
  children: ReactNode;
};

export function ShiftsTable({
  "aria-labelledby": labelledBy,
  shifts,
  isBusy,
  outlets,
  hasOutletNames,
  children,
}: ShiftsTableProps) {
  const intl = useIntl();
  const rows = shifts?.map((shift) => ({
    shift,
    difference: formatDifference(intl, shift.cashDifference),
  }));
  const differenceWidth = columnWidth(
    130,
    rows?.map(({ difference }) => difference) ?? [],
  );
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={
        openedByWidth +
        dateWidth +
        hoursWidth +
        differenceWidth +
        statusWidth +
        arrowWidth
      }
      isBusy={isBusy}
    >
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...shiftColumns.openedBy} />
          </TableHeaderCell>
          <TableHeaderCell width={dateWidth}>
            <FormattedMessage {...messages.date} />
          </TableHeaderCell>
          <TableHeaderCell width={hoursWidth}>
            <FormattedMessage {...shiftColumns.hours} />
          </TableHeaderCell>
          <TableHeaderCell width={differenceWidth} align="right">
            <FormattedMessage {...shiftColumns.difference} />
          </TableHeaderCell>
          <TableHeaderCell width={statusWidth}>
            <FormattedMessage {...shiftColumns.status} />
          </TableHeaderCell>
          <TableHeaderCell width={arrowWidth} isLabelHidden>
            <FormattedMessage {...shiftColumns.toShift} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!rows) return <TableSkeleton rows={6} columns={columnCount} />;
    if (rows.length === 0) {
      return <TableMessage columns={columnCount}>{children}</TableMessage>;
    }
    return rows.map(({ shift, difference }) => {
      const outlet = outlets.find(({ id }) => id === shift.outletId);
      const place = [shift.deviceName, hasOutletNames && outlet?.name];
      return (
        <TableRow key={shift.id}>
          <TableLinkCell
            to="/reports/shifts/$shiftId"
            params={{ shiftId: shift.id }}
            secondary={place.filter(Boolean).join(" · ")}
          >
            {personName(intl, shift.openedBy)}
          </TableLinkCell>
          <TableCell>{formatWeekdayDate(intl, shift.businessDate)}</TableCell>
          {renderHours(shift, outlet)}
          <TableCell align="right">{difference}</TableCell>
          <TableCell>
            <ShiftBadge status={shift.status} />
          </TableCell>
          <TableArrowCell />
        </TableRow>
      );
    });
  }

  function renderHours(shift: Shift, outlet: Outlet | undefined) {
    // An outlet that the person has got since the list of them was read.
    if (!outlet) return <TableCell>—</TableCell>;
    const { timeZone } = outlet;
    const zone = zoneOf(
      intl,
      shift.openedAt,
      timeZone,
      hasOutletNames ? outlets.map((each) => each.timeZone) : undefined,
    );
    return (
      <TableCell secondary={sayOtherCloseDate(intl, shift, timeZone)}>
        {formatHours(intl, shift, zone)}
      </TableCell>
    );
  }
}
