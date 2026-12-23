import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateOutlet } from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { NewOutletCost } from "./new-outlet-cost.tsx";
import { OutletDrawer } from "./outlet-drawer.tsx";

/** Also why the button does nothing, once it is known. */
export const onlySomeOutletsMessage = defineMessage({
  id: "outlets.add.onlySomeOutlets",
  defaultMessage:
    "Kamu hanya bekerja di beberapa outlet, jadi tidak bisa menambah outlet. Minta pemilik usaha menambahkannya.",
});
const messages = defineMessages({
  title: { id: "outlets.add.title", defaultMessage: "Tambah outlet" },
  missingRight: {
    id: "outlets.add.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa menambah outlet. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Tambah outlet lagi.",
  },
  savedBefore: {
    id: "outlets.add.savedBefore",
    defaultMessage:
      "Outlet ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
  done: { id: "outlets.add.done", defaultMessage: "Outlet ditambahkan" },
});

type AddOutletProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  onAdded: () => void;
};

export function AddOutlet({
  session,
  onAdded,
  onClose,
  returnFocusTo,
}: AddOutletProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second outlet.
  const [id] = useState(() => crypto.randomUUID());
  const create = useCreateOutlet({
    mutation: {
      // After a failure too: the outlet can exist although the answer got lost,
      // and the list has to show it before somebody adds it once more.
      onSettled: () =>
        void invalidateReads(
          queryClient,
          "/api/outlets",
          // It lists the outlets of the person, and Beranda opens no other.
          "/api/auth/get-session",
          "/api/subscription",
          "/api/invoices",
        ),
    },
  });

  return (
    <OutletDrawer
      session={session}
      title={intl.formatMessage(messages.title)}
      submitLabel={intl.formatMessage(messages.title)}
      isSaving={create.isPending}
      onSave={async (values) => {
        await create.mutateAsync({ data: { id, ...values } });
        showToast(intl.formatMessage(messages.done));
        onAdded();
      }}
      failureMessages={{
        "E-100009": intl.formatMessage(messages.savedBefore),
        "E-110011": intl.formatMessage(messages.missingRight),
        "E-180002": intl.formatMessage(onlySomeOutletsMessage),
      }}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <NewOutletCost session={session} />
    </OutletDrawer>
  );
}
