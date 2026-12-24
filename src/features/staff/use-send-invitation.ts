import { useQueryClient } from "@tanstack/react-query";
import { defineMessage, useIntl } from "react-intl";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateInvitation } from "../../lib/api/generated/endpoints.ts";
import type {
  InvitationCreate,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { keepInvitation } from "./invitations.ts";
import { readStaffAgain } from "./staff-queries.ts";

const sentMessage = defineMessage<{ name: string }>({
  id: "staff.invite.sent",
  defaultMessage: "Undangan untuk {name} dikirim",
});

/**
 * Sends an invitation and says so. A repeat with the same id and email sends no
 * second one.
 */
export function useSendInvitation(session: Session) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const create = useCreateInvitation({
    mutation: {
      onSuccess: ({ result }) => keepInvitation(queryClient, session, result),
      onSettled: (_, error) => void readStaffAgain(queryClient, error),
    },
  });
  return {
    isSending: create.isPending,
    send: async (
      { id: staffId, name }: Staff,
      invitation: Omit<InvitationCreate, "staffId">,
    ) => {
      await create.mutateAsync({ data: { ...invitation, staffId } });
      showToast(intl.formatMessage(sentMessage, { name }));
    },
  };
}
