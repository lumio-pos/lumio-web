import { useMutation, useQueryClient } from "@tanstack/react-query";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { deleteDevicePrinter } from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  DevicePrinter,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { nullOn } from "../../lib/api/null-on.ts";

const messages = defineMessages({
  confirm: {
    id: "devices.deletePrinter.confirm",
    defaultMessage: "Hapus printer",
  },
  failed: {
    id: "devices.deletePrinter.failed",
    defaultMessage: "Printer belum dihapus",
  },
  done: {
    id: "devices.deletePrinter.done",
    defaultMessage: "Printer dihapus",
  },
});
const messagesWithName = defineMessages<
  Record<"title" | "text" | "successor", { name: string }>
>({
  title: {
    id: "devices.deletePrinter.title",
    defaultMessage: "Hapus {name}?",
  },
  text: {
    id: "devices.deletePrinter.text",
    defaultMessage:
      "{name} tidak bisa mencetak ke printer ini lagi setelah sinkron berikutnya.",
  },
  successor: {
    id: "devices.deletePrinter.successor",
    defaultMessage: "{name} jadi printer utama untuk struk dan tiket pesanan.",
  },
});

type DeletePrinterProps = Pick<LayerProps, "onClose"> & {
  session: Session;
  device: Device;
  printer: DevicePrinter;
  /** The printer that becomes the main one in its place, when one does. */
  successor: DevicePrinter | undefined;
  onDeleted: () => void;
};

export function DeletePrinter({
  session,
  device,
  printer,
  successor,
  onClose,
  onDeleted,
}: DeletePrinterProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useMutation({
    // One that is gone already is what the person asked for.
    mutationFn: () =>
      nullOn("E-140011", deleteDevicePrinter(device.id, printer.id)),
    onSuccess: () => {
      onDeleted();
      showToast(intl.formatMessage(messages.done));
    },
    onSettled: () => void invalidateReads(queryClient, "/api/devices"),
  });

  return (
    <ConfirmDialog
      title={intl.formatMessage(messagesWithName.title, {
        name: printer.name,
      })}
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
      onConfirm={() => mutate()}
      onClose={onClose}
    >
      <FormattedMessage
        {...messagesWithName.text}
        values={{ name: device.name }}
      />
      {successor && (
        <>
          {" "}
          <FormattedMessage
            {...messagesWithName.successor}
            values={{ name: successor.name }}
          />
        </>
      )}
    </ConfirmDialog>
  );
}
