import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useUpdateDiscount } from "../../lib/api/generated/endpoints.ts";
import type {
  Discount,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { DiscountDrawer } from "./discount-drawer.tsx";
import { changesTo } from "./discount-input.ts";
import { TurnOffDiscount } from "./turn-off-discount.tsx";

const messages = defineMessages({
  save: { id: "discounts.edit.save", defaultMessage: "Simpan" },
  turnOff: { id: "discounts.edit.turnOff", defaultMessage: "Nonaktifkan" },
  turnOn: { id: "discounts.edit.turnOn", defaultMessage: "Aktifkan lagi" },
  saveFirst: {
    id: "discounts.edit.saveFirst",
    defaultMessage: "Simpan atau batalkan dulu perubahanmu.",
  },
  missingRight: {
    id: "discounts.edit.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mengubah diskon. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  done: { id: "discounts.edit.done", defaultMessage: "Perubahan disimpan" },
});

type EditDiscountProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** As the list had it when the drawer opened. */
  discount: Discount;
  discounts: Discount[] | undefined;
  onTurnOn: () => void;
};

export function EditDiscount({
  session,
  discount,
  discounts,
  onTurnOn,
  onClose,
  returnFocusTo,
}: EditDiscountProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [isTurningOff, setIsTurningOff] = useState(false);
  const update = useUpdateDiscount({
    mutation: {
      onSettled: () => void invalidateReads(queryClient, "/api/discounts"),
    },
  });

  return (
    <DiscountDrawer
      session={session}
      title={discount.name}
      discount={discount}
      discounts={discounts}
      submitLabel={intl.formatMessage(messages.save)}
      isSaving={update.isPending}
      onSave={async (values) => {
        const changes = changesTo(discount, values, update.variables?.data);
        if (Object.keys(changes).length > 0) {
          await update.mutateAsync({ discountId: discount.id, data: changes });
          showToast(intl.formatMessage(messages.done));
        }
        onClose();
      }}
      failureMessages={{
        "E-110011": intl.formatMessage(messages.missingRight),
      }}
      footerStart={(isDirty) => (
        <Button
          variant="ghost"
          isDisabled={update.isPending}
          // It closes the drawer, and with it goes what is typed.
          unavailableReason={
            isDirty ? intl.formatMessage(messages.saveFirst) : undefined
          }
          onPress={discount.isActive ? () => setIsTurningOff(true) : onTurnOn}
        >
          <FormattedMessage
            {...(discount.isActive ? messages.turnOff : messages.turnOn)}
          />
        </Button>
      )}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      {isTurningOff && (
        <TurnOffDiscount
          session={session}
          discount={discount}
          onTurnedOff={onClose}
          onClose={() => setIsTurningOff(false)}
          returnFocusTo={returnFocusTo}
        />
      )}
    </DiscountDrawer>
  );
}
