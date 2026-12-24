import { useQueryClient } from "@tanstack/react-query";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  getGetStaffQueryKey,
  getListInvitationsQueryKey,
  getListStaffQueryKey,
  useDeleteStaff,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { useShortName } from "./staff-names.ts";
import { readStaffAgain } from "./staff-queries.ts";
import { StaffSaveFailed } from "./staff-save-failed.tsx";
import { StatusQuestion } from "./status-question.tsx";

const messages = defineMessages({
  confirm: { id: "staff.delete.confirm", defaultMessage: "Hapus" },
  failed: { id: "staff.delete.failed", defaultMessage: "Profil belum dihapus" },
  close: { id: "staff.delete.close", defaultMessage: "Tutup" },
});
const messagesWithName = defineMessages<
  Record<
    "title" | "text" | "done" | "refusedTitle" | "refused" | "refusedInactive",
    { name: string }
  >
>({
  title: { id: "staff.delete.title", defaultMessage: "Hapus {name}?" },
  text: {
    id: "staff.delete.text",
    defaultMessage:
      "Profil {name} hilang dari daftar staf dan kasir. Profil yang sudah dihapus tidak bisa dikembalikan.",
  },
  done: { id: "staff.delete.done", defaultMessage: "{name} dihapus" },
  refusedTitle: {
    id: "staff.delete.refusedTitle",
    defaultMessage: "{name} tidak bisa dihapus",
  },
  refused: {
    id: "staff.delete.refused",
    defaultMessage:
      "{name} sudah punya PIN, akun, atau riwayat, jadi profilnya harus tetap tersimpan. Nonaktifkan supaya {name} tidak bisa masuk ke kasir atau back office.",
  },
  refusedInactive: {
    id: "staff.delete.refusedInactive",
    defaultMessage:
      "{name} sudah punya PIN, akun, atau riwayat, jadi profilnya harus tetap tersimpan.",
  },
});

type DeleteQuestionProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  profile: Staff;
  session: Session;
  /** Not when the person has left before the answer came. */
  onDeleted: () => void;
};

/** Takes a profile away that nobody has used. */
export function DeleteQuestion({
  profile,
  session,
  onDeleted,
  ...layerProps
}: DeleteQuestionProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const { id: staffId, name, isActive } = profile;
  const shortName = useShortName()(name);
  const { mutate, isPending, error } = useDeleteStaff({
    mutation: {
      onSuccess: () => {
        showToast(intl.formatMessage(messagesWithName.done, { name }));
        for (const queryKey of [
          getListStaffQueryKey(),
          getListInvitationsQueryKey(),
        ]) {
          void queryClient.invalidateQueries({ queryKey });
        }
        // The details are still open, and would say that they found nobody.
        void queryClient.invalidateQueries({
          queryKey: getGetStaffQueryKey(staffId),
          refetchType: "none",
        });
      },
      onError: (refusal) => void readStaffAgain(queryClient, refusal),
    },
  });

  const isInUse = error instanceof ApiError && error.hasCode("E-160004");
  const refusedTitle = intl.formatMessage(messagesWithName.refusedTitle, {
    name,
  });
  if (isInUse && isActive) {
    return (
      <StatusQuestion
        {...layerProps}
        action="deactivate"
        wording={{
          title: refusedTitle,
          text: (
            <FormattedMessage
              {...messagesWithName.refused}
              values={{ name: shortName }}
            />
          ),
        }}
        profile={profile}
        outlets={undefined}
        session={session}
      />
    );
  }
  return (
    <ConfirmDialog
      {...layerProps}
      title={intl.formatMessage(messagesWithName.title, { name })}
      confirmLabel={intl.formatMessage(messages.confirm)}
      tone="danger"
      isPending={isPending}
      failure={
        <StaffSaveFailed
          error={error}
          session={session}
          title={intl.formatMessage(messages.failed)}
        />
      }
      refusal={
        isInUse
          ? {
              title: refusedTitle,
              subtitle: (
                <FormattedMessage
                  {...messagesWithName.refusedInactive}
                  values={{ name: shortName }}
                />
              ),
              footer: (
                <CloseButton>
                  <FormattedMessage {...messages.close} />
                </CloseButton>
              ),
            }
          : undefined
      }
      onConfirm={() => mutate({ staffId }, { onSuccess: onDeleted })}
    >
      <FormattedMessage
        {...messagesWithName.text}
        values={{ name: shortName }}
      />
    </ConfirmDialog>
  );
}
