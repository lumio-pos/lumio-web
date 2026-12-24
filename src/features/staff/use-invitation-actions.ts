import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessages, useIntl } from "react-intl";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCancelInvitation } from "../../lib/api/generated/endpoints.ts";
import type {
  Invitation,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { keepInvitation } from "./invitations.ts";
import { readStaffAgain } from "./staff-queries.ts";
import { useSendInvitation } from "./use-send-invitation.ts";

const failureTitles = defineMessages({
  send: {
    id: "staff.invitation.notSent",
    defaultMessage: "Undangan belum terkirim",
  },
  cancel: {
    id: "staff.invitation.notCancelled",
    defaultMessage: "Undangan belum dibatalkan",
  },
});
const toastMessages = defineMessages<
  Record<"cancelled" | "accepted", { name: string }>
>({
  cancelled: {
    id: "staff.invitation.cancelled",
    defaultMessage: "Undangan untuk {name} dibatalkan",
  },
  accepted: {
    id: "staff.invitation.accepted",
    defaultMessage: "{name} sudah menerima undangannya",
  },
});

type ActionId = keyof typeof failureTitles;

/** An invitation without an answer. The same id goes on where it stopped. */
export type FailedInvitation = { id: string; email: string; error: Error };

type InvitationActionsOptions = {
  session: Session;
  /** The old invitation has ended, and the new one failed. */
  onNotReplaced: (profile: Staff, failed: FailedInvitation) => void;
};

/** What happens to an open invitation at once, without a question or a form. */
export function useInvitationActions({
  session,
  onNotReplaced,
}: InvitationActionsOptions) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  // Of this hook and not of the requests: "Kirim ulang" is two of them.
  const [running, setRunning] = useState<ActionId>();
  // A second press can come before `running` is rendered.
  const isRunning = useRef(false);
  const [failure, setFailure] = useState<{ title: string; error: Error }>();
  const { mutateAsync } = useCancelInvitation({
    mutation: {
      // After a lost answer the invitation may have ended, and nobody would send
      // the new one. The API takes a repeat and says what became of it.
      retry: (count, error) => count === 0 && error.isWithoutClearAnswer,
    },
  });
  const { send } = useSendInvitation(session);

  /** Ends the invitation and goes on, unless the person was faster. */
  async function run(
    action: ActionId,
    { name }: Staff,
    { id }: Invitation,
    goOn: (ended: Invitation) => Promise<void> | void,
  ) {
    if (isRunning.current) return;
    isRunning.current = true;
    setRunning(action);
    setFailure(undefined);
    try {
      const { result } = await mutateAsync({ invitationId: id });
      if (result.status === "accepted") {
        showToast(intl.formatMessage(toastMessages.accepted, { name }));
        await readStaffAgain(queryClient, null);
      } else {
        await goOn(result);
      }
    } catch (refusal) {
      const error = refusal as Error;
      setFailure({ title: intl.formatMessage(failureTitles[action]), error });
      void readStaffAgain(queryClient, error);
    }
    isRunning.current = false;
    setRunning(undefined);
  }

  return {
    running,
    failure,
    forgetFailure: () => setFailure(undefined),
    cancel: (profile: Staff, invitation: Invitation) =>
      run("cancel", profile, invitation, (ended) => {
        keepInvitation(queryClient, session, ended);
        showToast(
          intl.formatMessage(toastMessages.cancelled, { name: profile.name }),
        );
        void readStaffAgain(queryClient, null);
      }),
    // The API takes a new one only when the old one has ended.
    sendAgain: (profile: Staff, invitation: Invitation) =>
      run("send", profile, invitation, async (ended) => {
        const next = { id: crypto.randomUUID(), email: ended.email };
        try {
          await send(profile, next);
        } catch (error) {
          keepInvitation(queryClient, session, ended);
          onNotReplaced(profile, { ...next, error: error as Error });
        }
      }),
  };
}
