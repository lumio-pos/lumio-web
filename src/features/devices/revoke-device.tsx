import { useQueryClient } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  getGetDeviceQueryKey,
  useRevokeDevice,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { formatPlace } from "./device-place.ts";

const messages = defineMessages({
  text: {
    id: "devices.revoke.text",
    defaultMessage:
      "Perangkat ini langsung tidak bisa dipakai jualan. Penjualan yang belum terkirim tetap masuk dulu, paling lama 7 hari, lalu data di perangkat dihapus.",
  },
  confirm: { id: "devices.revoke.confirm", defaultMessage: "Cabut akses" },
  failed: {
    id: "devices.revoke.failed",
    defaultMessage: "Akses belum dicabut",
  },
});
const titleMessage = defineMessage<{ name: string }>({
  id: "devices.revoke.title",
  defaultMessage: "Cabut akses {name}?",
});
export const revokedMessage = defineMessage<{ name: string }>({
  id: "devices.revoke.done",
  defaultMessage: "Akses {name} dicabut",
});

type RevokeDeviceProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  device: Device;
  outlet: Outlet | undefined;
  session: Session;
};

/** Cuts off a till for good, such as a tablet that is lost. */
export function RevokeDevice({
  device,
  outlet,
  session,
  onClose,
  returnFocusTo,
}: RevokeDeviceProps) {
  const { id, name } = device;
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useRevokeDevice({
    mutation: {
      onSuccess: (answer) => {
        queryClient.setQueryData(getGetDeviceQueryKey(id), answer);
        onClose();
        showToast(intl.formatMessage(revokedMessage, { name }));
      },
      onSettled: () => void invalidateReads(queryClient, "/api/devices"),
    },
  });

  return (
    <ConfirmDialog
      title={intl.formatMessage(titleMessage, { name })}
      confirmLabel={intl.formatMessage(messages.confirm)}
      tone="danger"
      isPending={isPending}
      failure={
        <SaveFailed
          error={error}
          session={session}
          title={intl.formatMessage(messages.failed)}
        />
      }
      onConfirm={() => mutate({ deviceId: id })}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <div>{formatPlace(intl, device, outlet)}</div>
      <FormattedMessage {...messages.text} />
    </ConfirmDialog>
  );
}
