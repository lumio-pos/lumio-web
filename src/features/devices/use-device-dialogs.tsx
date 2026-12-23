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

const messages = defineMessages({
  connect: {
    id: "devices.action.connect",
    defaultMessage: "Hubungkan perangkat",
  },
  reconnect: {
    id: "devices.action.reconnect",
    defaultMessage: "Buat kode hubungkan ulang",
  },
  noOutlet: {
    id: "devices.action.noOutlet",
    defaultMessage: "Buat outlet dulu",
  },
  outletsMissing: {
    id: "devices.action.outletsMissing",
    defaultMessage: "Nama outlet belum bisa dimuat.",
  },
});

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
  const [started, setStarted] = useState<{ device?: Device }>();
  const activeOutlets = outlets?.filter(({ isActive }) => isActive) ?? [];
  const onlyOutlet = activeOutlets.length === 1 ? activeOutlets[0] : undefined;

  const connect = (device?: Device) => {
    flushSync(() => setStarted({ device }));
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
    dialog: started && (
      <ConnectDevice
        device={started.device}
        outlets={activeOutlets}
        outletId={started.device?.outletId ?? outletId ?? onlyOutlet?.id}
        session={session}
        formRef={codeFormRef}
        onClose={() => setStarted(undefined)}
        returnFocusTo={returnFocusTo}
      />
    ),
  };

  /** Nothing for a device whose access was revoked. */
  function toActions(device: Device) {
    if (!canManage || device.state === "revoked") return undefined;
    return {
      // A business that may only read lacks no more than new devices.
      reconnect: {
        id: "reconnect",
        label: intl.formatMessage(messages.reconnect),
        unavailableReason: outletsMissing,
        onAction: () => connect(device),
      },
    };
  }
}
