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
import { nullOn } from "../../lib/api/null-on.ts";
import { ApiError } from "../../lib/api/request.ts";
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
  // Of this hook and not of the requests: "Kirim ulang" is up to three of them.
  const [running, setRunning] = useState<ActionId>();
  // A second press can come before `running` is rendered.
  const isRunning = useRef(false);
  // The same until the API has answered. It knows a repeat by it, and sends no
  // second email when only the answer got lost.
  const nextId = useRef<string>(undefined);
  const [failure, setFailure] = useState<{ title: string; error: Error }>();
  const { mutateAsync } = useCancelInvitation({
    mutation: {
      // After a lost answer the invitation may have ended, and nobody would send
      // the new one. The API takes a repeat and says what became of it.
      retry: (count, error) => count === 0 && error.isWithoutClearAnswer,
    },
  });
  const { send } = useSendInvitation(session);

  async function run(action: ActionId, work: () => Promise<void>) {
    if (isRunning.current) return;
    isRunning.current = true;
    setRunning(action);
    setFailure(undefined);
    try {
      await work();
      nextId.current = undefined;
    } catch (refusal) {
      const error = refusal as Error;
      setFailure({ title: intl.formatMessage(failureTitles[action]), error });
      void readStaffAgain(queryClient, error);
    }
    isRunning.current = false;
    setRunning(undefined);
  }

  /** Gives the invitation as it ended, or nothing when the person was faster. */
  async function end(
    { name }: Staff,
    { id }: Invitation,
  ): Promise<Invitation | undefined> {
    const { result } = await mutateAsync({ invitationId: id });
    if (result.status !== "accepted") return result;
    showToast(intl.formatMessage(toastMessages.accepted, { name }));
    await readStaffAgain(queryClient, null);
    return undefined;
  }

  return {
    running,
    failure,
    forgetFailure: () => setFailure(undefined),
    cancel: (profile: Staff, invitation: Invitation) =>
      run("cancel", async () => {
        const ended = await end(profile, invitation);
        if (!ended) return;
        keepInvitation(queryClient, session, ended);
        showToast(
          intl.formatMessage(toastMessages.cancelled, { name: profile.name }),
        );
        void readStaffAgain(queryClient, null);
      }),
    sendAgain: (profile: Staff, invitation: Invitation) =>
      run("send", async () => {
        nextId.current ??= crypto.randomUUID();
        const next = { id: nextId.current, email: invitation.email };
        // Whoever works in only some outlets of the person may cancel, but not
        // send. So the new one goes first, and the old one ends only when it is
        // what stands in the way.
        const sent = await nullOn("E-110016", send(profile, next));
        if (sent) return;
        const ended = await end(profile, invitation);
        if (!ended) return;
        try {
          await send(profile, next);
        } catch (error) {
          keepInvitation(queryClient, session, ended);
          // Something else about the person stands in the way, and nothing that
          // is typed in the dialog would change it.
          if (error instanceof ApiError && error.hasCode("E-110016")) {
            throw error;
          }
          void readStaffAgain(queryClient, error as Error);
          onNotReplaced(profile, { ...next, error: error as Error });
        }
      }),
  };
}
