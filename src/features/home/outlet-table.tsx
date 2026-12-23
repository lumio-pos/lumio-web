import { StorefrontIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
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
} from "../../components/ui/table/table.tsx";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed, isLoading } from "./failure.ts";
import { openShiftsQuery } from "./open-shifts.ts";
import styles from "./outlet-table.module.css";
import type { HomeOutlet } from "./outlets.ts";
import { type SalesProps, sumSales } from "./sales-summary.ts";
import { SkeletonBar } from "./skeleton-bar.tsx";

const messages = defineMessages({
  title: { id: "home.outlets.title", defaultMessage: "Per outlet hari ini" },
  outlet: { id: "home.outlets.outlet", defaultMessage: "Outlet" },
  netSales: {
    id: "home.outlets.netSales",
    defaultMessage: "Penjualan bersih",
  },
  salesCount: { id: "home.outlets.salesCount", defaultMessage: "Transaksi" },
});
const openShiftsMessage = defineMessage<{ zone: string; count: number }>({
  id: "home.outlets.openShifts",
  defaultMessage:
    "{zone} · {count, plural, =0 {Tidak ada shift buka} other {# shift buka}}",
});

const zoneLabels: Record<Outlet["timeZone"], string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

type OutletTableProps = SalesProps & { session: Session };

export function OutletTable({ sales, outlets, session }: OutletTableProps) {
  const titleId = useId();
  const canViewShifts = session.permissions.includes("shifts.view");
  const { data, isError } = useQuery({
    ...openShiftsQuery(session),
    enabled: canViewShifts,
  });
  // The cache keeps the last count after a failure and for a role that has lost
  // the permission, and nothing beside a count says how old it is.
  const openShifts = canViewShifts && !isError ? data : undefined;
  return (
    // No section: the frame of the table is a region of that name already.
    <div className={styles.block} aria-busy={!outlets || isLoading(sales)}>
      <h2 id={titleId} className={`lumio-text-title-m ${styles.title}`}>
        <FormattedMessage {...messages.title} />
      </h2>
      {/* Leaves 184 for the names. */}
      <Table aria-labelledby={titleId} minWidth={434}>
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.outlet} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={150}>
              <FormattedMessage {...messages.netSales} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={100}>
              <FormattedMessage {...messages.salesCount} />
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          {outlets
            ? outlets.map((outlet) => (
                <OutletRow
                  key={outlet.id}
                  outlet={outlet}
                  sales={sales}
                  openShifts={openShifts}
                />
              ))
            : session.outletIds.map((id) => <SkeletonRow key={id} />)}
        </tbody>
      </Table>
    </div>
  );
}

type OutletRowProps = Pick<SalesProps, "sales"> & {
  outlet: HomeOutlet;
  /** By the id of the outlet. Undefined when nobody can say how many. */
  openShifts: Map<string, number> | undefined;
};

function OutletRow({ outlet, sales, openShifts }: OutletRowProps) {
  const intl = useIntl();
  const zone = zoneLabels[outlet.timeZone];
  const today =
    sales.data && sumSales(sales.data.rows, [outlet], { daysAgo: 0 });
  const noFigure = hasFailed(sales) ? "–" : <SkeletonBar width={64} />;
  return (
    <tr>
      <TableCell
        isRowHeader
        icon={StorefrontIcon}
        secondary={
          openShifts
            ? intl.formatMessage(openShiftsMessage, {
                zone,
                count: openShifts.get(outlet.id) ?? 0,
              })
            : zone
        }
      >
        {outlet.name}
      </TableCell>
      <TableCell align="right">
        {today ? formatRupiah(intl, today.netAmount) : noFigure}
      </TableCell>
      <TableCell align="right">
        {today ? intl.formatNumber(today.salesCount) : noFigure}
      </TableCell>
    </tr>
  );
}

function SkeletonRow() {
  return (
    <tr>
      <TableCell icon={StorefrontIcon} secondary={<SkeletonBar width={96} />}>
        <SkeletonBar width={160} />
      </TableCell>
      <TableCell align="right">
        <SkeletonBar width={64} />
      </TableCell>
      <TableCell align="right">
        <SkeletonBar width={64} />
      </TableCell>
    </tr>
  );
}
