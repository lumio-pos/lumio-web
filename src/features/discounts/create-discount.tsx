import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defineMessages, useIntl } from "react-intl";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateDiscount } from "../../lib/api/generated/endpoints.ts";
import type {
  Discount,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { DiscountDrawer } from "./discount-drawer.tsx";

const messages = defineMessages({
  title: { id: "discounts.create.title", defaultMessage: "Buat diskon" },
  missingRight: {
    id: "discounts.create.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mengubah diskon. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Buat diskon lagi.",
  },
  savedBefore: {
    id: "discounts.create.savedBefore",
    defaultMessage:
      "Diskon ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
  done: { id: "discounts.create.done", defaultMessage: "Diskon dibuat" },
});

type CreateDiscountProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  discounts: Discount[] | undefined;
  onCreated: () => void;
};

export function CreateDiscount({
  session,
  discounts,
  onCreated,
  ...layerProps
}: CreateDiscountProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second discount.
  const [id] = useState(() => crypto.randomUUID());
  const create = useCreateDiscount({
    mutation: {
      // After a failure too: the discount can exist although no answer came.
      onSettled: () => void invalidateReads(queryClient, "/api/discounts"),
    },
  });

  return (
    <DiscountDrawer
      {...layerProps}
      session={session}
      title={intl.formatMessage(messages.title)}
      discounts={discounts}
      submitLabel={intl.formatMessage(messages.title)}
      isSaving={create.isPending}
      onSave={async ({ name, kind, scope, requiresBeneficiary, ...values }) => {
        const { startsOn, endsOn } = values;
        await create.mutateAsync({
          data: {
            id,
            name,
            kind,
            scope,
            requiresBeneficiary,
            // The contract wants the values of the kind, and only those.
            ...(values.percent !== null && { percent: values.percent }),
            ...(values.amount !== null && { amount: values.amount }),
            ...(values.itemIds !== null && {
              buyQuantity: values.buyQuantity,
              getQuantity: values.getQuantity,
              itemIds: values.itemIds,
            }),
            ...(startsOn && { startsOn }),
            ...(endsOn && { endsOn }),
          },
        });
        showToast(intl.formatMessage(messages.done));
        onCreated();
      }}
      failureMessages={{
        "E-100009": intl.formatMessage(messages.savedBefore),
        "E-110011": intl.formatMessage(messages.missingRight),
      }}
    />
  );
}
