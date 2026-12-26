import { DeviceTabletIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { DetailList } from "../../components/ui/detail-list/detail-list.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { getListDevicesQueryKey } from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  DevicePrinter,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDateTime } from "../../lib/format.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import {
  exampleReceiptNumber,
  type OutletWithPrefix,
} from "../../lib/receipt-prefix.ts";
import { DeviceBadge } from "./device-badge.tsx";
import styles from "./device-details.module.css";
import { formatPlace } from "./device-place.ts";
import { deviceQuery } from "./device-queries.ts";
import {
  formatAge,
  formatLastDayForSales,
  formatLastSync,
  formatSilence,
  useHasSentAll,
  zoneAt,
} from "./device-times.ts";
import { OutletsFailed } from "./outlets-failed.tsx";
import { PrinterForm } from "./printer-form.tsx";
import { PrintersSection } from "./printers-section.tsx";
import { type DeviceAction, useDeviceDialogs } from "./use-device-dialogs.tsx";
import { usePrinters } from "./use-printers.ts";
import { useRevokerName } from "./use-revoker-name.ts";

const messages = defineMessages({
  title: { id: "devices.details.title", defaultMessage: "Perangkat" },
  failed: {
    id: "devices.details.failed",
    defaultMessage: "Detail perangkat belum bisa dibuka",
  },
  goneTitle: {
    id: "devices.details.goneTitle",
    defaultMessage: "Perangkat ini tidak ditemukan",
  },
  gone: {
    id: "devices.details.gone",
    defaultMessage:
      "Tautannya mungkin salah, atau perangkat ini dari outlet yang tidak bisa kamu buka.",
  },
  seeAll: {
    id: "devices.details.seeAll",
    defaultMessage: "Lihat semua perangkat",
  },
  locked: {
    id: "devices.details.locked",
    defaultMessage:
      "Jualan di perangkat ini terkunci sampai perangkat online lagi.",
  },
  name: { id: "devices.details.name", defaultMessage: "Nama" },
  outlet: { id: "devices.details.outlet", defaultMessage: "Outlet" },
  letter: { id: "devices.details.letter", defaultMessage: "Huruf nota" },
  since: {
    id: "devices.details.since",
    defaultMessage: "Terhubung sejak",
  },
  sync: { id: "devices.details.sync", defaultMessage: "Sinkron" },
  lastContact: {
    id: "devices.details.lastContact",
    defaultMessage: "Kontak terakhir",
  },
  lastSync: {
    id: "devices.details.lastSync",
    defaultMessage: "Sinkron terakhir",
  },
  allSalesIn: {
    id: "devices.details.allSalesIn",
    defaultMessage: "Semua penjualan dari perangkat ini sudah masuk.",
  },
  reconnectTitle: {
    id: "devices.details.reconnectTitle",
    defaultMessage: "Hubungkan ulang",
  },
  reconnect: {
    id: "devices.details.reconnect",
    defaultMessage:
      "Pakai kalau perangkat minta dihubungkan lagi atau dipindah ke outlet lain. Perangkat pengganti dihubungkan sebagai perangkat baru.",
  },
  revoke: {
    id: "devices.details.revoke",
    defaultMessage:
      "Perangkat tidak bisa dipakai jualan lagi. Penjualan yang belum terkirim tetap masuk dulu, lalu data di perangkat dihapus.",
  },
  revokedTitle: {
    id: "devices.details.revokedTitle",
    defaultMessage: "Akses dicabut",
  },
});
const messagesWithValues = defineMessages<{
  letterValue: { letter: string; example: string };
  salesUntil: { date: string };
  revoked: { time: string };
  revokedBy: { time: string; name: string };
}>({
  letterValue: {
    id: "devices.details.letterValue",
    defaultMessage: "{letter} (seperti {example})",
  },
  salesUntil: {
    id: "devices.details.salesUntil",
    defaultMessage:
      "Penjualan yang belum terkirim masih bisa masuk sampai {date}.",
  },
  revoked: {
    id: "devices.details.revoked",
    defaultMessage:
      "Dicabut {time}. Perangkat ini tidak bisa dihubungkan ulang; hubungkan sebagai perangkat baru.",
  },
  revokedBy: {
    id: "devices.details.revokedBy",
    defaultMessage:
      "Dicabut {time} oleh {name}. Perangkat ini tidak bisa dihubungkan ulang; hubungkan sebagai perangkat baru.",
  },
});

type DeviceDetailsProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  deviceId: string;
  /** What the list knows, until the device itself is there. */
  row: Device | undefined;
  session: Session;
};

/** One device, beside the list. */
export function DeviceDetails({
  deviceId,
  row,
  session,
  ...layerProps
}: DeviceDetailsProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const details = useQuery(deviceQuery(deviceId));
  const outlets = useQuery(outletsQuery(session));

  const isGone = details.data === null;
  useEffect(() => {
    if (!isGone) return;
    // The list can still show what the API no longer finds.
    void queryClient.invalidateQueries({ queryKey: getListDevicesQueryKey() });
  }, [isGone, queryClient]);

  const known = details.data?.result ?? row;
  const isUnknown = known === undefined && hasFailed(details);
  const device = isLoading(outlets) ? undefined : known;
  const outlet: OutletWithPrefix | undefined = outlets.data?.find(
    ({ id }) => id === device?.outletId,
  );
  const failed = [
    ...(isUnknown ? [details] : []),
    ...(hasFailed(outlets) ? [outlets] : []),
  ];
  const isRetrying = failed.some(({ isFetching }) => isFetching);
  const { titleRef, retry } = useRetry(failed);
  const onRetry = () => void retry();
  const { toActions, dialog } = useDeviceDialogs({
    session,
    outlets: outlets.data,
    returnFocusTo: titleRef,
  });
  const actions = device && toActions(device);
  const hasSentAll = useHasSentAll(device);
  const revokerName = useRevokerName(device, session);
  const printers = usePrinters(deviceId, device, session);
  const [printerForm, setPrinterForm] = useState<{
    device: Device;
    printer?: DevicePrinter;
  }>();
  // What opened the details. After the form they come back as a new drawer, which
  // takes the form for its opener.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const [wasInForm, setWasInForm] = useState(false);
  const openerOrTitle = {
    get current() {
      // Opened by their address they have none, and a row can be gone by now.
      const isThere = opener?.isConnected && opener !== document.body;
      return isThere ? opener : (layerProps.returnFocusTo?.current ?? null);
    },
  };
  const closePrinterForm = () => {
    flushSync(() => {
      setPrinterForm(undefined);
      setWasInForm(true);
    });
    // The details come back as a new drawer, which would start at its top.
    printers.titleRef.current?.focus();
  };

  if (isGone) {
    return (
      <Drawer
        {...layerProps}
        title={intl.formatMessage(messages.goneTitle)}
        footer={
          // Whatever had the focus is gone with the device.
          <CloseButton autoFocus>
            <FormattedMessage {...messages.seeAll} />
          </CloseButton>
        }
      >
        <DetailsText>
          <FormattedMessage {...messages.gone} />
        </DetailsText>
      </Drawer>
    );
  }
  if (printerForm) {
    return (
      <PrinterForm
        session={session}
        device={printerForm.device}
        outlet={outlet}
        printer={printerForm.printer}
        printers={printers}
        onClose={closePrinterForm}
      />
    );
  }

  return (
    <Drawer
      {...layerProps}
      returnFocusTo={wasInForm ? openerOrTitle : layerProps.returnFocusTo}
      title={device?.name ?? intl.formatMessage(messages.title)}
      subtitle={device && formatPlace(intl, device, outlet)}
      icon={
        <span className={styles.tile}>
          <DeviceTabletIcon aria-hidden className={styles.tileIcon} />
        </span>
      }
    >
      <PendingStatus
        isPending={(!device && !isUnknown) || printers.isLoading}
      />
      <div className={styles.sections}>
        {device?.state === "locked" && (
          <StatusBanner
            tone="warning"
            title={formatSilence(intl, device)}
            isStatic
          >
            <FormattedMessage {...messages.locked} />
          </StatusBanner>
        )}
        <DetailsSection
          title={intl.formatMessage(messages.title)}
          titleRef={titleRef}
          actions={actions && renderButton("secondary", actions.rename)}
        >
          {renderFacts()}
        </DetailsSection>
        {device && (
          <DetailsSection title={intl.formatMessage(messages.sync)}>
            <div>
              <DeviceBadge state={device.state} />
            </div>
            <DetailList
              items={[
                {
                  label: intl.formatMessage(messages.lastContact),
                  value: formatAge(intl, device.lastContactAt, outlet),
                },
                {
                  label: intl.formatMessage(messages.lastSync),
                  value: formatLastSync(intl, device, outlet),
                },
              ]}
            />
            {renderSales(device)}
          </DetailsSection>
        )}
        {device && printers.isShown && (
          <PrintersSection
            session={session}
            printers={printers}
            onAdd={() => setPrinterForm({ device })}
            onChange={(printer) => setPrinterForm({ device, printer })}
          />
        )}
        {actions && (
          <>
            <DetailsSection
              title={intl.formatMessage(messages.reconnectTitle)}
              actions={renderButton("secondary", actions.reconnect)}
            >
              <DetailsText>
                <FormattedMessage {...messages.reconnect} />
              </DetailsText>
            </DetailsSection>
            <DetailsSection
              title={actions.revoke.label}
              actions={renderButton("danger", actions.revoke)}
            >
              <DetailsText>
                <FormattedMessage {...messages.revoke} />
              </DetailsText>
            </DetailsSection>
          </>
        )}
        {device?.revokedAt != null && (
          <DetailsSection title={intl.formatMessage(messages.revokedTitle)}>
            <DetailsText>
              {formatRevocation(formatFullTime(device.revokedAt))}
            </DetailsText>
          </DetailsSection>
        )}
      </div>
      {dialog}
    </Drawer>
  );

  function renderButton(
    variant: "secondary" | "danger",
    { label, unavailableReason, onAction }: DeviceAction,
  ) {
    return (
      <Button
        variant={variant}
        size="small"
        unavailableReason={unavailableReason}
        onPress={onAction}
      >
        {label}
      </Button>
    );
  }

  function formatFullTime(instant: string) {
    return formatDateTime(intl, instant, zoneAt(intl, instant, outlet));
  }

  function formatLetter(letter: string) {
    // Without one the tablet makes it, and only the tablet knows it.
    if (!outlet?.receiptPrefix) return letter;
    return intl.formatMessage(messagesWithValues.letterValue, {
      letter,
      example: exampleReceiptNumber(outlet.receiptPrefix, letter),
    });
  }

  function formatRevocation(time: string) {
    return revokerName
      ? intl.formatMessage(messagesWithValues.revokedBy, {
          time,
          name: revokerName,
        })
      : intl.formatMessage(messagesWithValues.revoked, { time });
  }

  function renderFacts() {
    if (isUnknown) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={isRetrying}
          onRetry={onRetry}
        />
      );
    }
    if (!device) {
      return [240, 180, 280].map((width) => (
        <SkeletonBar key={width} width={width} />
      ));
    }
    return (
      <>
        <DetailList
          items={[
            { label: intl.formatMessage(messages.name), value: device.name },
            {
              label: intl.formatMessage(messages.outlet),
              value: outlet?.name ?? "–",
            },
            {
              label: intl.formatMessage(messages.letter),
              value: formatLetter(device.deviceLetter),
            },
            {
              label: intl.formatMessage(messages.since),
              value: formatFullTime(device.enrolledAt),
            },
          ]}
        />
        {failed.length > 0 && (
          <OutletsFailed isRetrying={isRetrying} onRetry={onRetry} />
        )}
      </>
    );
  }

  /** Only what the page can know about sales that are not in yet. */
  function renderSales(shown: Device) {
    if (hasSentAll) {
      return (
        <DetailsText>
          <FormattedMessage {...messages.allSalesIn} />
        </DetailsText>
      );
    }
    const date =
      shown.revokedAt !== null &&
      formatLastDayForSales(intl, shown.revokedAt, outlet);
    return (
      date && (
        <DetailsText>
          <FormattedMessage
            {...messagesWithValues.salesUntil}
            values={{ date }}
          />
        </DetailsText>
      )
    );
  }
}
