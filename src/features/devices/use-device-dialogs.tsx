import { type RefObject, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { defineMessages, useIntl } from "react-intl";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Device,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ConnectDevice } from "./connect-device.tsx";
import { RenameDevice } from "./rename-device.tsx";
import { RevokeDevice } from "./revoke-device.tsx";

const messages = defineMessages({
  connect: {
    id: "devices.action.connect",
    defaultMessage: "Hubungkan perangkat",
  },
  rename: { id: "devices.action.rename", defaultMessage: "Ubah nama" },
  reconnect: {
    id: "devices.action.reconnect",
    defaultMessage: "Buat kode hubungkan ulang",
  },
  revoke: { id: "devices.action.revoke", defaultMessage: "Cabut akses" },
  noOutlet: {
    id: "devices.action.noOutlet",
    defaultMessage: "Buat outlet dulu",
  },
  outletsMissing: {
    id: "devices.action.outletsMissing",
    defaultMessage: "Nama outlet belum bisa dimuat.",
  },
});

export type DeviceAction = {
  id: string;
  label: string;
  /** Why it cannot be done now. */
  unavailableReason?: string;
  onAction: () => void;
};

/** What waits for an answer in its dialog. */
type Started =
  | { id: "connect"; device?: Device }
  | { id: "rename" | "revoke"; device: Device };

type DeviceDialogs = {
  session: Session;
  /** The archived ones included. Undefined after they failed. */
  outlets: Outlet[] | undefined;
  /** Where a new device most likely goes. */
  outletId?: string;
  returnFocusTo: RefObject<HTMLElement | null>;
};

/**
 * What the person may do with devices, and the dialog that asks about it, to be
 * rendered where it is to stand above.
 */
export function useDeviceDialogs({
  session,
  outlets,
  outletId,
  returnFocusTo,
}: DeviceDialogs) {
  const intl = useIntl();
  const codeFormRef = useRef<HTMLFormElement>(null);
  const [started, setStarted] = useState<Started>();
  const activeOutlets = outlets?.filter(({ isActive }) => isActive) ?? [];
  const onlyOutlet = activeOutlets.length === 1 ? activeOutlets[0] : undefined;

  const connect = (device?: Device) => {
    flushSync(() => setStarted({ id: "connect", device }));
    // With one outlet there is nothing to choose. The press sends, and not the
    // dialog by itself, because every request makes another code.
    if (onlyOutlet) codeFormRef.current?.requestSubmit();
  };
  const canManage = session.permissions.includes("devices.manage");
  const outletsMissing = outlets
    ? undefined
    : intl.formatMessage(messages.outletsMissing);

  return {
    /** Undefined for a role that may not, like the actions below. */
    connectNew: canManage
      ? {
          label: intl.formatMessage(messages.connect),
          unavailableReason:
            readOnlyReason(intl, session) ??
            outletsMissing ??
            (activeOutlets.length === 0
              ? intl.formatMessage(messages.noOutlet)
              : undefined),
          onAction: () => connect(),
        }
      : undefined,
    toActions,
    dialog: started && renderDialog(started),
  };

  /** Nothing for a device whose access was revoked. */
  function toActions(device: Device) {
    if (!canManage || device.state === "revoked") return undefined;
    return {
      rename: {
        id: "rename",
        label: intl.formatMessage(messages.rename),
        unavailableReason: readOnlyReason(intl, session),
        onAction: () => setStarted({ id: "rename", device }),
      },
      // A business that may only read can still do these two.
      reconnect: {
        id: "reconnect",
        label: intl.formatMessage(messages.reconnect),
        unavailableReason: outletsMissing,
        onAction: () => connect(device),
      },
      revoke: {
        id: "revoke",
        label: intl.formatMessage(messages.revoke),
        onAction: () => setStarted({ id: "revoke", device }),
      },
    };
  }

  function renderDialog({ id, device }: Started) {
    const layerProps = {
      session,
      onClose: () => setStarted(undefined),
      returnFocusTo,
    };
    if (id === "rename") {
      return <RenameDevice {...layerProps} device={device} />;
    }
    if (id === "revoke") {
      return (
        <RevokeDevice
          {...layerProps}
          device={device}
          outlet={outlets?.find(({ id: each }) => each === device.outletId)}
        />
      );
    }
    return (
      <ConnectDevice
        {...layerProps}
        device={device}
        outlets={activeOutlets}
        outletId={device?.outletId ?? outletId ?? onlyOutlet?.id}
        formRef={codeFormRef}
      />
    );
  }
}
