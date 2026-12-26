import { DeviceTabletIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Table, TableCell } from "../../components/ui/table/table.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useArchiveOutlet } from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";
import { isLoading } from "../../lib/query-state.ts";
import styles from "./archive-outlet.module.css";
import { tabletsInUseQuery } from "./outlet-queries.ts";

const messages = defineMessages<{
  title: { name: string };
  hasTablets: { name: string; count: number };
  hasSomeTablets: { name: string };
  letter: { letter: string };
}>({
  title: { id: "outlets.archive.title", defaultMessage: "Arsipkan {name}?" },
  hasTablets: {
    id: "outlets.archive.hasTablets",
    defaultMessage: "{name} masih punya {count, number} tablet",
  },
  hasSomeTablets: {
    id: "outlets.archive.hasSomeTablets",
    defaultMessage: "{name} masih punya tablet",
  },
  letter: {
    id: "outlets.archive.letter",
    defaultMessage: "Huruf nota {letter}",
  },
});
const plainMessages = defineMessages({
  consequences: {
    id: "outlets.archive.consequences",
    defaultMessage:
      "Outlet ini tidak bisa dipakai jualan dan tidak bisa dibuka lagi. Penjualan dan laporannya tetap ada.",
  },
  bill: {
    id: "outlets.archive.bill",
    defaultMessage: "Tagihannya berjalan sampai akhir periode ini.",
  },
  confirm: { id: "outlets.archive.confirm", defaultMessage: "Arsipkan" },
  notArchived: {
    id: "outlets.archive.notArchived",
    defaultMessage: "Outlet belum diarsipkan",
  },
  done: { id: "outlets.archive.done", defaultMessage: "Outlet diarsipkan" },
  revokeFirst: {
    id: "outlets.archive.revokeFirst",
    defaultMessage:
      "Cabut akses tablet ini di Perangkat dulu, lalu arsipkan outletnya. Penjualan yang belum terkirim tetap masuk.",
  },
  active: { id: "outlets.archive.active", defaultMessage: "Aktif" },
  locked: { id: "outlets.archive.locked", defaultMessage: "Terkunci" },
  close: { id: "outlets.archive.close", defaultMessage: "Tutup" },
  openDevices: {
    id: "outlets.archive.openDevices",
    defaultMessage: "Buka Perangkat",
  },
});
type ArchiveOutletProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  outlet: Outlet;
  onArchived: () => void;
};

/** Asks first. The API refuses while a tablet can still sell for the outlet. */
export function ArchiveOutlet({
  session,
  outlet: { id, name },
  onArchived,
  ...layerProps
}: ArchiveOutletProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const archive = useArchiveOutlet({
    mutation: {
      onSuccess: () => {
        showToast(intl.formatMessage(plainMessages.done));
        onArchived();
      },
      onSettled: () =>
        void invalidateReads(queryClient, "/api/outlets", "/api/subscription"),
    },
  });
  const hasTablets =
    archive.error instanceof ApiError && archive.error.hasCode("E-180003");
  const canViewDevices = session.permissions.includes("devices.view");
  const tablets = useQuery({
    ...tabletsInUseQuery(id),
    enabled: hasTablets && canViewDevices,
  });
  const isReadingTablets = tablets.isEnabled && isLoading(tablets);

  return (
    <ConfirmDialog
      {...layerProps}
      title={intl.formatMessage(messages.title, { name })}
      confirmLabel={intl.formatMessage(plainMessages.confirm)}
      tone="danger"
      isPending={archive.isPending || isReadingTablets}
      failure={
        <SaveFailed
          error={hasTablets ? null : archive.error}
          session={session}
          title={intl.formatMessage(plainMessages.notArchived)}
        />
      }
      refusal={
        hasTablets && !isReadingTablets
          ? describeTablets(intl, { id, name }, canViewDevices, tablets.data)
          : undefined
      }
      onConfirm={() => archive.mutate({ outletId: id })}
    >
      <FormattedMessage {...plainMessages.consequences} />
      {/* A trial has no bill. */}
      {session.subscriptionStatus.state !== "trial" && (
        <>
          {" "}
          <FormattedMessage {...plainMessages.bill} />
        </>
      )}
    </ConfirmDialog>
  );
}

/** Without the tablets when the person may not see them, or none loaded. */
function describeTablets(
  intl: IntlShape,
  { id, name }: Pick<Outlet, "id" | "name">,
  canViewDevices: boolean,
  tablets: Device[] = [],
) {
  const count = tablets.length;
  const title = count
    ? intl.formatMessage(messages.hasTablets, { name, count })
    : intl.formatMessage(messages.hasSomeTablets, { name });
  return {
    title,
    subtitle: <FormattedMessage {...plainMessages.revokeFirst} />,
    children: count > 0 && (
      <div className={styles.tablets}>
        <TabletTable aria-label={title} tablets={tablets} />
      </div>
    ),
    footer: (
      <>
        <CloseButton>
          <FormattedMessage {...plainMessages.close} />
        </CloseButton>
        {canViewDevices && (
          <ButtonLink to="/devices" search={{ outletId: id }}>
            <FormattedMessage {...plainMessages.openDevices} />
          </ButtonLink>
        )}
      </>
    ),
  };
}

type TabletTableProps = { "aria-label": string; tablets: Device[] };

function TabletTable({ tablets, ...name }: TabletTableProps) {
  const intl = useIntl();
  return (
    // With a width its frame can be reached by the keyboard.
    <Table {...name} minWidth={0}>
      <colgroup>
        <col />
        <col width={130} />
      </colgroup>
      <tbody>
        {tablets.map((tablet) => (
          <tr key={tablet.id}>
            <TableCell
              isRowHeader
              icon={DeviceTabletIcon}
              secondary={intl.formatMessage(messages.letter, {
                letter: tablet.deviceLetter,
              })}
            >
              {tablet.name}
            </TableCell>
            <TableCell>
              {tablet.state === "locked" ? (
                <Badge tone="warning">
                  <FormattedMessage {...plainMessages.locked} />
                </Badge>
              ) : (
                <Badge tone="success">
                  <FormattedMessage {...plainMessages.active} />
                </Badge>
              )}
            </TableCell>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
