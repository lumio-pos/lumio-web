import { StorefrontIcon } from "@phosphor-icons/react";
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
import type { List } from "../../lib/api/all-pages.ts";
import type {
  Device,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { devicesQuery } from "./devices.ts";
import {
  hasFailed,
  isLoading,
  type UndatedQuery,
  useUndatedQuery,
} from "./failure.ts";
import { LastSync } from "./last-sync.tsx";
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
  lastSync: {
    id: "home.outlets.lastSync",
    defaultMessage: "Sinkron terakhir",
  },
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

type OutletTableProps = SalesProps & { now: Date; session: Session };

export function OutletTable({
  sales,
  outlets,
  now,
  session,
}: OutletTableProps) {
  const titleId = useId();
  const { data: openShifts } = useUndatedQuery({
    ...openShiftsQuery(session),
    enabled: session.permissions.includes("shifts.view"),
  });
  const devices = useUndatedQuery({
    ...devicesQuery(session),
    enabled: session.permissions.includes("devices.view"),
  });
  const hasLastSync = devices.canView;
  const isBusy =
    !outlets || isLoading(sales) || (hasLastSync && isLoading(devices));
  return (
    // No section: the frame of the table is a region of that name already.
    <div className={styles.block} aria-busy={isBusy}>
      <h2 id={titleId} className={`lumio-text-title-m ${styles.title}`}>
        <FormattedMessage {...messages.title} />
      </h2>
      {/* Leaves 184 for the names. */}
      <Table aria-labelledby={titleId} minWidth={hasLastSync ? 584 : 434}>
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
            {hasLastSync && (
              <TableHeaderCell width={150}>
                <FormattedMessage {...messages.lastSync} />
              </TableHeaderCell>
            )}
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
                  devices={devices}
                  now={now}
                />
              ))
            : session.outletIds.map((id) => (
                <SkeletonRow key={id} hasLastSync={hasLastSync} />
              ))}
        </tbody>
      </Table>
    </div>
  );
}

type OutletRowProps = Pick<SalesProps, "sales"> & {
  outlet: HomeOutlet;
  /** By the id of the outlet. Undefined when nobody can say how many. */
  openShifts: Map<string, number> | undefined;
  devices: UndatedQuery<List<Device>>;
  now: Date;
};

function OutletRow({
  outlet,
  sales,
  openShifts,
  devices,
  now,
}: OutletRowProps) {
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
      {devices.canView && (
        <TableCell>
          {/* It counts from the time that comes with the sales. */}
          {isLoading(sales) || isLoading(devices) ? (
            <SkeletonBar width={80} />
          ) : (
            <LastSync devices={devices.data} outlet={outlet} now={now} />
          )}
        </TableCell>
      )}
    </tr>
  );
}

function SkeletonRow({ hasLastSync }: { hasLastSync: boolean }) {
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
      {hasLastSync && (
        <TableCell>
          <SkeletonBar width={80} />
        </TableCell>
      )}
    </tr>
  );
}
