import { DeviceTabletIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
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
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Device,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";
import { DeviceBadge } from "./device-badge.tsx";
import {
  formatLastSync,
  formatSilence,
  isConnectedToday,
} from "./device-times.ts";

const messages = defineMessages({
  name: { id: "devices.table.name", defaultMessage: "Nama" },
  outlet: { id: "devices.table.outlet", defaultMessage: "Outlet" },
  status: { id: "devices.table.status", defaultMessage: "Status" },
  lastSync: {
    id: "devices.table.lastSync",
    defaultMessage: "Sinkron terakhir",
  },
  connectedToday: {
    id: "devices.table.connectedToday",
    defaultMessage: "Baru terhubung hari ini",
  },
});
const letterMessage = defineMessage<{ letter: string }>({
  id: "devices.table.letter",
  defaultMessage: "Huruf nota {letter}",
});

const columns = 4;

type DevicesTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while the rows are still to come. */
  devices: Device[] | undefined;
  /** Other rows are on their way. */
  isBusy: boolean;
  /** The archived ones included. Undefined after they failed. */
  outlets: Outlet[] | undefined;
  /** What to say when there is no row. */
  children: ReactNode;
};

export function DevicesTable({
  "aria-labelledby": labelledBy,
  devices,
  isBusy,
  outlets,
  children,
}: DevicesTableProps) {
  return (
    <Table aria-labelledby={labelledBy} minWidth={968} isBusy={isBusy}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.name} />
          </TableHeaderCell>
          <TableHeaderCell width={256}>
            <FormattedMessage {...messages.outlet} />
          </TableHeaderCell>
          <TableHeaderCell width={176}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          <TableHeaderCell width={216}>
            <FormattedMessage {...messages.lastSync} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {devices ? (
          devices.map((device) => (
            <DeviceRow
              key={device.id}
              device={device}
              outlet={outlets?.find(({ id }) => id === device.outletId)}
            />
          ))
        ) : (
          <TableSkeleton rows={6} columns={columns} />
        )}
        {devices?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
      </tbody>
    </Table>
  );
}

type DeviceRowProps = { device: Device; outlet: Outlet | undefined };

function DeviceRow({ device, outlet }: DeviceRowProps) {
  const intl = useIntl();
  return (
    <TableRow>
      <TableCell
        isRowHeader
        icon={DeviceTabletIcon}
        secondary={intl.formatMessage(letterMessage, {
          letter: device.deviceLetter,
        })}
      >
        {device.name}
      </TableCell>
      <TableCell>{outlet?.name ?? "–"}</TableCell>
      <TableCell>
        <DeviceBadge state={device.state} />
      </TableCell>
      <TableCell secondary={describeSync()}>
        {formatLastSync(intl, device, outlet)}
      </TableCell>
    </TableRow>
  );

  function describeSync(): string | undefined {
    if (device.state === "locked") return formatSilence(intl, device);
    if (device.lastSyncAt === null && isConnectedToday(intl, device, outlet)) {
      return intl.formatMessage(messages.connectedToday);
    }
  }
}
