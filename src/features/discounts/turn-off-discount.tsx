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
import { useUpdateDiscount } from "../../lib/api/generated/endpoints.ts";
import type {
  Discount,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { everyOutletMessage } from "./every-outlet-message.ts";

const messages = defineMessages<{
  title: { name: string };
  done: { name: string };
}>({
  title: {
    id: "discounts.turnOff.title",
    defaultMessage: "Nonaktifkan {name}?",
  },
  done: {
    id: "discounts.turnOff.done",
    defaultMessage: "{name} dinonaktifkan",
  },
});
const consequencesMessage = defineMessage({
  id: "discounts.turnOff.consequences",
  defaultMessage:
    "Kasir tidak bisa memilihnya lagi setelah tablet sinkron. Penjualan yang sudah memakainya tetap tercatat. Kamu bisa mengaktifkannya lagi nanti.",
});
const confirmMessage = defineMessage({
  id: "discounts.turnOff.confirm",
  defaultMessage: "Nonaktifkan",
});
const failedMessage = defineMessage({
  id: "discounts.turnOff.failed",
  defaultMessage: "Diskon belum dinonaktifkan",
});

type TurnOffDiscountProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  discount: Discount;
  onTurnedOff: () => void;
};

export function TurnOffDiscount({
  session,
  discount: { id, name },
  onTurnedOff,
  ...layerProps
}: TurnOffDiscountProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const turnOff = useUpdateDiscount({
    mutation: {
      onSuccess: () => {
        showToast(intl.formatMessage(messages.done, { name }));
        onTurnedOff();
      },
      onSettled: () => void invalidateReads(queryClient, "/api/discounts"),
    },
  });

  return (
    <ConfirmDialog
      {...layerProps}
      title={intl.formatMessage(messages.title, { name })}
      confirmLabel={intl.formatMessage(confirmMessage)}
      tone="primary"
      isPending={turnOff.isPending}
      failure={
        <SaveFailed
          error={turnOff.error}
          session={session}
          title={intl.formatMessage(failedMessage)}
          messages={{ "E-180002": intl.formatMessage(everyOutletMessage) }}
        />
      }
      onConfirm={() =>
        turnOff.mutate({ discountId: id, data: { isActive: false } })
      }
    >
      <FormattedMessage {...consequencesMessage} />
    </ConfirmDialog>
  );
}
