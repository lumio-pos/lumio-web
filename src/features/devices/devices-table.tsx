import { DeviceTabletIcon } from "@phosphor-icons/react";
import { linkOptions } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { RowMenu } from "../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Device,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";
import { opensRecord } from "../../lib/record-in-address.ts";
import { DeviceBadge } from "./device-badge.tsx";
import {
  formatLastSync,
  formatSilence,
  isConnectedToday,
} from "./device-times.ts";
import type { useDeviceDialogs } from "./use-device-dialogs.tsx";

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
  actions: { id: "devices.table.actions", defaultMessage: "Aksi" },
  details: { id: "devices.table.details", defaultMessage: "Lihat detail" },
});
export const letterMessage = defineMessage<{ letter: string }>({
  id: "devices.table.letter",
  defaultMessage: "Huruf nota {letter}",
});

const columns = 5;

type DevicesTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while the rows are still to come. */
  devices: Device[] | undefined;
  /** Other rows are on their way. */
  isBusy: boolean;
  /** The archived ones included. Undefined after they failed. */
  outlets: Outlet[] | undefined;
  toActions: ReturnType<typeof useDeviceDialogs>["toActions"];
  /** What to say when there is no row. */
  children: ReactNode;
};

export function DevicesTable({
  "aria-labelledby": labelledBy,
  devices,
  isBusy,
  outlets,
  toActions,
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
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.actions} />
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
              toActions={toActions}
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

type DeviceRowProps = Pick<DevicesTableProps, "toActions"> & {
  device: Device;
  outlet: Outlet | undefined;
};

function DeviceRow({ device, outlet, toActions }: DeviceRowProps) {
  const intl = useIntl();
  const details = linkOptions({
    to: ".",
    search: (last) => ({ ...last, deviceId: device.id }),
    ...opensRecord,
  });
  return (
    <TableRow>
      <TableLinkCell
        {...details}
        icon={DeviceTabletIcon}
        secondary={intl.formatMessage(letterMessage, {
          letter: device.deviceLetter,
        })}
      >
        {device.name}
      </TableLinkCell>
      <TableCell>{outlet?.name ?? "–"}</TableCell>
      <TableCell>
        <DeviceBadge state={device.state} />
      </TableCell>
      <TableCell secondary={describeSync()}>
        {formatLastSync(intl, device, outlet)}
      </TableCell>
      <TableActionCell>
        <RowMenu
          name={device.name}
          actions={[
            {
              id: "details",
              label: intl.formatMessage(messages.details),
              link: details,
            },
            ...Object.values(toActions(device) ?? {}),
          ]}
        />
      </TableActionCell>
    </TableRow>
  );

  function describeSync(): string | undefined {
    if (device.state === "locked") return formatSilence(intl, device);
    if (device.lastSyncAt === null && isConnectedToday(intl, device, outlet)) {
      return intl.formatMessage(messages.connectedToday);
    }
  }
}
