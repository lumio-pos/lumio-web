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
import { useUpdateTender } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Tender,
} from "../../lib/api/generated/model/index.valibot.ts";
import { everyOutletMessage } from "./every-outlet-message.ts";
import { readTendersAgain } from "./tender-queries.ts";

const messages = defineMessages<{
  title: { name: string };
  consequences: { name: string };
  done: { name: string };
}>({
  title: {
    id: "settings.turnOffTender.title",
    defaultMessage: "Nonaktifkan {name}?",
  },
  consequences: {
    id: "settings.turnOffTender.consequences",
    defaultMessage:
      "{name} langsung keluar dari daftar semua outlet, dan hilang dari tablet setelah sinkron berikutnya. Kalau nanti diaktifkan lagi, centang lagi di tiap outlet.",
  },
  done: {
    id: "settings.turnOffTender.done",
    defaultMessage: "{name} dinonaktifkan",
  },
});
const confirmMessage = defineMessage({
  id: "settings.turnOffTender.confirm",
  defaultMessage: "Nonaktifkan",
});
const notDoneMessage = defineMessage({
  id: "settings.turnOffTender.notDone",
  defaultMessage: "Metode bayar belum dinonaktifkan",
});

type TurnOffTenderProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  tender: Tender;
};

/** It leaves every outlet at once, and does not come back by itself. */
export function TurnOffTender({
  session,
  tender: { id, name },
  onClose,
  returnFocusTo,
}: TurnOffTenderProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const turnOff = useUpdateTender({
    mutation: {
      onSuccess: () => {
        showToast(intl.formatMessage(messages.done, { name }));
        onClose();
      },
      onSettled: () => void readTendersAgain(queryClient),
    },
  });
  return (
    <ConfirmDialog
      title={intl.formatMessage(messages.title, { name })}
      confirmLabel={intl.formatMessage(confirmMessage)}
      tone="danger"
      isPending={turnOff.isPending}
      failure={
        <SaveFailed
          error={turnOff.error}
          session={session}
          title={intl.formatMessage(notDoneMessage)}
          messages={{ "E-180002": intl.formatMessage(everyOutletMessage) }}
        />
      }
      onConfirm={() =>
        turnOff.mutate({ tenderId: id, data: { isActive: false } })
      }
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <FormattedMessage {...messages.consequences} values={{ name }} />
    </ConfirmDialog>
  );
}
