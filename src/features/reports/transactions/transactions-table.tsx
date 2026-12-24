import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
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
  SaleSummary,
} from "../../../lib/api/generated/model/index.valibot.ts";
import {
  formatRupiah,
  formatShortDateTime,
  formatTime,
} from "../../../lib/format.ts";
import { flagMessages, orderMessage } from "./labels.ts";
import { zoneOf } from "./outlet-zone.ts";
import { SaleBadge } from "./sale-status.tsx";
import type { SellerNames } from "./seller-names.ts";

const messages = defineMessages({
  time: { id: "reports.transactions.time", defaultMessage: "Waktu" },
  receipt: { id: "reports.transactions.receipt", defaultMessage: "No. struk" },
  cashier: { id: "reports.transactions.cashier", defaultMessage: "Kasir" },
  method: { id: "reports.transactions.method", defaultMessage: "Metode" },
  status: { id: "reports.transactions.status", defaultMessage: "Status" },
  total: { id: "reports.transactions.total", defaultMessage: "Total" },
  open: { id: "reports.transactions.open", defaultMessage: "Buka" },
});

type TransactionsTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  sales: SaleSummary[] | undefined;
  /** Other ones are on their way. */
  isBusy: boolean;
  /** All of the person, for the names and the clocks. */
  outlets: Outlet[];
  /** The sales can be of several outlets. */
  hasOutletNames: boolean;
  /** The sales can be of several dates. */
  hasDates: boolean;
  names: SellerNames;
  /** Shown in place of the rows when there is no sale. */
  children: ReactNode;
};

export function TransactionsTable({
  "aria-labelledby": labelledBy,
  sales,
  isBusy,
  outlets,
  hasOutletNames,
  hasDates,
  names,
  children,
}: TransactionsTableProps) {
  const intl = useIntl();
  const columnCount = names.canSeeAny ? 7 : 6;
  const zones = [...new Set(outlets.map(({ timeZone }) => timeZone))];
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={names.canSeeAny ? 1012 : 832}
      isBusy={isBusy}
    >
      <thead>
        <tr>
          {/* Wide enough for a date of another year, or for the zone. */}
          <TableHeaderCell width={hasDates ? 144 : 100}>
            <FormattedMessage {...messages.time} />
          </TableHeaderCell>
          <TableHeaderCell>
            <FormattedMessage {...messages.receipt} />
          </TableHeaderCell>
          {names.canSeeAny && (
            <TableHeaderCell width={180}>
              <FormattedMessage {...messages.cashier} />
            </TableHeaderCell>
          )}
          <TableHeaderCell width={190}>
            <FormattedMessage {...messages.method} />
          </TableHeaderCell>
          <TableHeaderCell width={150}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          <TableHeaderCell width={130} align="right">
            <FormattedMessage {...messages.total} />
          </TableHeaderCell>
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.open} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!sales) return <TableSkeleton rows={6} columns={columnCount} />;
    if (sales.length === 0) {
      return <TableMessage columns={columnCount}>{children}</TableMessage>;
    }
    return sales.map((sale) => (
      <TableRow key={sale.id}>
        <TableCell>{formatSoldAt(sale)}</TableCell>
        <TableLinkCell
          to="/reports/transactions/$saleId"
          params={{ saleId: sale.id }}
          secondary={describe(sale)}
        >
          {sale.receiptNumber}
        </TableLinkCell>
        {names.canSeeAny && (
          <TableCell secondary={names.tills?.get(sale.deviceId)}>
            {names.isLoading ? (
              <SkeletonBar width={90} />
            ) : (
              (names.staff?.get(sale.staffId) ?? "—")
            )}
          </TableCell>
        )}
        <TableCell>
          {sale.tenders.map(({ name }) => name).join(" + ") || "—"}
        </TableCell>
        <TableCell>
          <SaleBadge status={sale.status} flags={sale.flags} />
        </TableCell>
        <TableCell align="right">
          {formatRupiah(intl, sale.totalAmount)}
        </TableCell>
        <TableArrowCell />
      </TableRow>
    ));
  }

  function formatSoldAt({ soldAt, outletId }: SaleSummary): string {
    const outlet = outlets.find(({ id }) => id === outletId);
    // An outlet that the person has got since the list of them was read.
    if (!outlet) return "—";
    const zone = zoneOf(
      intl,
      soldAt,
      outlet.timeZone,
      hasOutletNames ? zones : undefined,
    );
    return hasDates
      ? formatShortDateTime(intl, soldAt, zone)
      : formatTime(intl, soldAt, zone);
  }

  function describe({ orderNumber, flags, outletId }: SaleSummary): string {
    const outlet = outlets.find(({ id }) => id === outletId);
    const parts = [
      intl.formatMessage(orderMessage, { number: orderNumber }),
      flags.length > 0 && intl.formatMessage(flagMessages[flags[0]]),
      hasOutletNames && outlet?.name,
    ];
    return parts.filter(Boolean).join(" · ");
  }
}
