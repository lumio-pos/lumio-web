import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defineMessages, useIntl } from "react-intl";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateStaff } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { StaffDrawer } from "./staff-drawer.tsx";
import type { StaffInput } from "./staff-input.ts";
import { readStaffAgain, useStaffChoices } from "./staff-queries.ts";
import { usualRole } from "./staff-rights.ts";

const messages = defineMessages({
  title: { id: "staff.add.title", defaultMessage: "Tambah staf" },
  note: {
    id: "staff.add.note",
    defaultMessage:
      "Staf baru belum punya PIN. Kamu bisa mengaturnya setelah menyimpan.",
  },
  savedBefore: {
    id: "staff.add.savedBefore",
    defaultMessage:
      "Staf ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
  missingRight: {
    id: "staff.add.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa menambah staf. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  done: { id: "staff.add.done", defaultMessage: "Staf ditambahkan" },
});

type AddStaffProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** The outlet that the list shows. The new person most likely works there. */
  outletId: string | undefined;
  onAdded: (profile: Staff) => void;
};

export function AddStaff({
  session,
  outletId,
  onAdded,
  onClose,
  returnFocusTo,
}: AddStaffProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const choices = useStaffChoices(session);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second person.
  const [id] = useState(() => crypto.randomUUID());
  const [defaultValues] = useState((): StaffInput => {
    const [first, ...others] = choices.outlets.map((outlet) => outlet.id);
    const likely = outletId ?? (others.length === 0 ? first : undefined);
    return {
      name: "",
      roleId: usualRole(choices.roles)?.id ?? null,
      outlets: { hasAll: false, ids: likely === undefined ? [] : [likely] },
    };
  });
  const create = useCreateStaff({
    mutation: {
      onSettled: (_, error) => void readStaffAgain(queryClient, error),
    },
  });

  return (
    <StaffDrawer
      session={session}
      title={intl.formatMessage(messages.title)}
      defaultValues={defaultValues}
      choices={choices}
      note={intl.formatMessage(messages.note)}
      isSaving={create.isPending}
      onSave={async (values) => {
        const { result } = await create.mutateAsync({
          data: { id, ...values },
        });
        showToast(intl.formatMessage(messages.done));
        onAdded(result);
      }}
      failureMessages={{
        "E-100009": intl.formatMessage(messages.savedBefore),
        "E-110011": intl.formatMessage(messages.missingRight),
      }}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    />
  );
}
