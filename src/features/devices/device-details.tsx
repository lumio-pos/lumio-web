import { DeviceTabletIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { DetailList } from "../../components/ui/detail-list/detail-list.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import {
  getListDevicesQueryKey,
  useGetDevice,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { formatDateTime } from "../../lib/format.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { DetailsSection, DetailsText } from "./details-section.tsx";
import { DeviceBadge } from "./device-badge.tsx";
import styles from "./device-details.module.css";
import {
  formatAge,
  formatLastDayForSales,
  formatLastSync,
  formatSilence,
  hasSentAll,
  zoneAt,
} from "./device-times.ts";
import { letterMessage } from "./devices-table.tsx";
import { OutletsFailed } from "./outlets-failed.tsx";
import { type DeviceAction, useDeviceDialogs } from "./use-device-dialogs.tsx";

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
  letterValue: { letter: string };
  salesUntil: { date: string };
  revoked: { time: string };
}>({
  letterValue: {
    id: "devices.details.letterValue",
    defaultMessage: "{letter} (nomor nota diawali {letter})",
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
  const details = useGetDevice(deviceId, { query: { staleTime: 60_000 } });
  const outlets = useQuery(outletsQuery(session));

  const isGone =
    details.error instanceof ApiError && details.error.hasCode("E-170001");
  useEffect(() => {
    if (!isGone) return;
    // The list can still show what the API no longer finds.
    void queryClient.invalidateQueries({ queryKey: getListDevicesQueryKey() });
  }, [isGone, queryClient]);

  const known = details.data?.result ?? row;
  const isUnknown = known === undefined && hasFailed(details);
  const device = isLoading(outlets) ? undefined : known;
  const outlet = outlets.data?.find(({ id }) => id === device?.outletId);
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

  if (isGone) {
    return (
      <Drawer
        {...layerProps}
        title={intl.formatMessage(messages.goneTitle)}
        footer={
          <CloseButton>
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

  return (
    <Drawer
      {...layerProps}
      title={device?.name ?? intl.formatMessage(messages.title)}
      subtitle={
        device &&
        [
          outlet?.name,
          intl.formatMessage(letterMessage, { letter: device.deviceLetter }),
        ]
          .filter(Boolean)
          .join(" · ")
      }
      icon={
        <span className={styles.tile}>
          <DeviceTabletIcon aria-hidden className={styles.tileIcon} />
        </span>
      }
    >
      <PendingStatus isPending={!device && !isUnknown} />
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
              <FormattedMessage
                {...messagesWithValues.revoked}
                values={{ time: formatFullTime(device.revokedAt) }}
              />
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
              value: intl.formatMessage(messagesWithValues.letterValue, {
                letter: device.deviceLetter,
              }),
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
    if (hasSentAll(shown)) {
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
