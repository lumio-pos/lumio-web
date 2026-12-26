import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  getGetStaffQueryKey,
  useUpdateStaff,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { isLoading } from "../../lib/query-state.ts";
import { allStaffQuery } from "../../lib/staff.ts";
import { invitationOf, keepInvitation } from "./invitations.ts";
import { StaffDrawer } from "./staff-drawer.tsx";
import { changesTo, type StaffValues, toStaffInput } from "./staff-input.ts";
import { useShortName } from "./staff-names.ts";
import {
  readStaffAgain,
  useStaffChoices,
  useStaffLookups,
} from "./staff-queries.ts";
import { isLastOwner } from "./staff-rights.ts";

const messages = defineMessages({
  title: { id: "staff.edit.title", defaultMessage: "Ubah profil" },
  note: {
    id: "staff.edit.note",
    defaultMessage: "Perubahan muncul di kasir setelah sinkron berikutnya.",
  },
  lastOwnerTitle: {
    id: "staff.edit.lastOwnerTitle",
    defaultMessage: "Peran dan outletmu belum bisa diganti",
  },
  lastOwner: {
    id: "staff.edit.lastOwner",
    defaultMessage:
      "Kamu satu-satunya Pemilik yang bekerja di semua outlet. Perlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
  },
  otherLastOwnerTitle: {
    id: "staff.edit.otherLastOwnerTitle",
    defaultMessage: "Peran dan outletnya belum bisa diganti",
  },
  missingRight: {
    id: "staff.edit.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mengubah staf. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  done: { id: "staff.edit.done", defaultMessage: "Perubahan disimpan" },
});
const roleMessages = defineMessages<{ elsewhere: { name: string } }>({
  elsewhere: {
    id: "staff.edit.roleElsewhere",
    defaultMessage:
      "Hanya orang yang mengelola semua outlet {name} yang bisa mengganti perannya.",
  },
});
const otherLastOwnerMessage = defineMessage<{ name: string }>({
  id: "staff.edit.otherLastOwner",
  defaultMessage:
    "{name} satu-satunya Pemilik yang bekerja di semua outlet. Perlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
});
const invitationMessages = defineMessages<{
  title: { name: string };
  text: { name: string; email: string };
}>({
  title: {
    id: "staff.edit.invitationTitle",
    defaultMessage: "Undangan {name} akan dibatalkan",
  },
  text: {
    id: "staff.edit.invitation",
    defaultMessage:
      "Begitu peran baru disimpan, undangan ke {email} berhenti berlaku. Kirim undangan baru kalau {name} tetap perlu back office.",
  },
});

type EditStaffProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** As it was when the drawer opened. */
  profile: Staff;
  /** Also when there was nothing to change. */
  onSaved: (profile: Staff) => void;
};

export function EditStaff({
  session,
  profile,
  onSaved,
  onClose,
  returnFocusTo,
}: EditStaffProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const choices = useStaffChoices(session, profile);
  const everybody = useQuery(allStaffQuery(session));
  const { invitations } = useStaffLookups(session);
  const invitation = invitationOf(profile, invitations);
  const name = useShortName()(profile.name);
  const update = useUpdateStaff({
    mutation: {
      onSuccess: (answer) => {
        queryClient.setQueryData(getGetStaffQueryKey(profile.id), answer);
        if (invitation && answer.result.roleId !== profile.roleId) {
          // It ended with the old role, and reading the list again can fail.
          keepInvitation(queryClient, session, {
            ...invitation,
            status: "cancelled",
          });
        }
      },
      onSettled: (_, error) => {
        void readStaffAgain(queryClient, error);
        if (profile.id === session.staffId) {
          // It holds the name, the role and the outlets of the person. After an
          // error too, because the answer to a stored change can get lost.
          void invalidateReads(queryClient, "/api/auth/get-session");
        }
      },
    },
  });

  const isOwner = choices.roles.some(
    (role) => role.isOwner && role.id === profile.roleId,
  );
  const isLast =
    everybody.data !== undefined &&
    isLastOwner(profile, everybody.data, choices.roles);

  return (
    <StaffDrawer
      session={session}
      title={intl.formatMessage(messages.title)}
      subtitle={profile.name}
      staffId={profile.id}
      defaultValues={toStaffInput(profile)}
      choices={choices}
      areRightsFixed={isLast || (isOwner && isLoading(everybody))}
      roleNotice={renderRoleNotice}
      note={intl.formatMessage(messages.note)}
      isSaving={update.isPending}
      onSave={async (values) => {
        const changes = changesTo(profile, values, update.variables?.data);
        if (Object.keys(changes).length === 0) return onSaved(profile);
        const { result } = await update.mutateAsync({
          staffId: profile.id,
          data: changes,
        });
        showToast(intl.formatMessage(messages.done));
        onSaved(result);
      }}
      roleRefusal={roleRefusal}
      failureMessages={{
        "E-110011": intl.formatMessage(messages.missingRight),
      }}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    />
  );

  function roleRefusal(values: StaffValues) {
    const changes = changesTo(profile, values);
    // The API shows a user of some outlets none of the others, so only the flag
    // for all outlets tells that a new role is refused whatever the outlets are.
    const isAboutRole =
      "roleId" in changes &&
      (!("outletIds" in changes) ||
        (profile.hasAllOutlets && !choices.canGiveAll));
    if (!isAboutRole) return undefined;
    return intl.formatMessage(roleMessages.elsewhere, { name });
  }

  function renderRoleNotice(roleId: string | null) {
    if (isLast) {
      // Somebody else can hold every permission in a role of their own.
      const isSelf = profile.id === session.staffId;
      return (
        <StatusBanner
          tone="neutral"
          title={intl.formatMessage(
            isSelf ? messages.lastOwnerTitle : messages.otherLastOwnerTitle,
          )}
          isStatic
        >
          {isSelf ? (
            <FormattedMessage {...messages.lastOwner} />
          ) : (
            <FormattedMessage {...otherLastOwnerMessage} values={{ name }} />
          )}
        </StatusBanner>
      );
    }
    if (!invitation || roleId === profile.roleId) return null;
    return (
      <StatusBanner
        tone="warning"
        title={intl.formatMessage(invitationMessages.title, { name })}
      >
        <FormattedMessage
          {...invitationMessages.text}
          values={{ name, email: invitation.email }}
        />
      </StatusBanner>
    );
  }
}
