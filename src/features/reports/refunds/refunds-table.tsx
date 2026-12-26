import type { ReactNode } from "react";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";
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
  RefundSummary,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import { describeReason, refundColumns } from "../transactions/labels.ts";
import { formatRowTime } from "../transactions/outlet-zone.ts";
import { RefundFlags } from "../transactions/refund-flags.tsx";

const openMessage = defineMessage({
  id: "reports.refunds.open",
  defaultMessage: "Buka struk",
});

// Wide enough for a date of another year with its zone.
const timeWidth = 200;
const byWidth = 160;
const reasonWidth = 210;
const tenderWidth = 180;
const arrowWidth = 72;

type RefundsTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  refunds: RefundSummary[] | undefined;
  /** Other ones are on their way. */
  isBusy: boolean;
  /** All of the person, for the names and the clocks. */
  outlets: Outlet[];
  /** The refunds can be of several outlets. */
  hasOutletNames: boolean;
  /** The refunds can be of several dates. */
  hasDates: boolean;
  /** Shown in place of the rows when there is no refund. */
  children: ReactNode;
};

export function RefundsTable({
  "aria-labelledby": labelledBy,
  refunds,
  isBusy,
  outlets,
  hasOutletNames,
  hasDates,
  children,
}: RefundsTableProps) {
  const intl = useIntl();
  const amountWidth = columnWidth(
    132,
    refunds?.map(({ totalAmount }) => formatRupiah(intl, -totalAmount)) ?? [],
  );
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={
        timeWidth +
        byWidth +
        reasonWidth +
        tenderWidth +
        amountWidth +
        arrowWidth
      }
      isBusy={isBusy}
    >
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...refundColumns.time} />
          </TableHeaderCell>
          <TableHeaderCell width={byWidth}>
            <FormattedMessage {...refundColumns.by} />
          </TableHeaderCell>
          <TableHeaderCell width={reasonWidth}>
            <FormattedMessage {...refundColumns.reason} />
          </TableHeaderCell>
          <TableHeaderCell width={tenderWidth}>
            <FormattedMessage {...refundColumns.tender} />
          </TableHeaderCell>
          <TableHeaderCell width={amountWidth} align="right">
            <FormattedMessage {...refundColumns.amount} />
          </TableHeaderCell>
          <TableHeaderCell width={arrowWidth} isLabelHidden>
            <FormattedMessage {...openMessage} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!refunds) return <TableSkeleton rows={6} columns={6} />;
    if (refunds.length === 0) {
      return <TableMessage columns={6}>{children}</TableMessage>;
    }
    return refunds.map((refund) => (
      <TableRow key={refund.id}>
        <TableLinkCell
          to="/reports/transactions/$saleId"
          params={{ saleId: refund.saleId }}
          secondary={
            hasOutletNames &&
            outlets.find(({ id }) => id === refund.outletId)?.name
          }
        >
          {formatRowTime(intl, refund.createdAt, refund.outletId, {
            outlets,
            hasOutletNames,
            hasDates,
          })}
        </TableLinkCell>
        <TableCell>{refund.staffName}</TableCell>
        <TableCell
          isWrapped
          secondary={
            refund.flags.length > 0 && <RefundFlags flags={refund.flags} />
          }
        >
          {describeReason(intl, refund.reason)}
        </TableCell>
        <TableCell>{refund.tenderName}</TableCell>
        <TableCell align="right">
          {formatRupiah(intl, -refund.totalAmount)}
        </TableCell>
        <TableArrowCell />
      </TableRow>
    ));
  }
}
