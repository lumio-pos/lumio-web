import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import type { Ref } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import type {
  Invitation,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsSection, DetailsText } from "./details-section.tsx";
import { invitationOf } from "./invitations.ts";
import { AccessBadge } from "./staff-badges.tsx";

const messages = defineMessages({
  title: { id: "staff.access.title", defaultMessage: "Akses back office" },
  invite: { id: "staff.access.invite", defaultMessage: "Undang" },
});
const messagesWithName = defineMessages<
  Record<
    "hasAccess" | "hasStopped" | "notInvited" | "notActive",
    { name: string }
  >
>({
  hasAccess: {
    id: "staff.access.hasAccess",
    defaultMessage:
      "{name} bisa masuk ke back office dengan email dan kata sandinya.",
  },
  hasStopped: {
    id: "staff.access.hasStopped",
    defaultMessage:
      "Akun {name} masih tersimpan. Aksesnya kembali setelah {name} aktif, tapi {name} perlu masuk lagi.",
  },
  notInvited: {
    id: "staff.access.notInvited",
    defaultMessage:
      "Belum punya akses. Undang lewat email kalau {name} perlu membuka back office.",
  },
  notActive: {
    id: "staff.access.notActive",
    defaultMessage:
      "Belum punya akses. Aktifkan {name} dulu sebelum mengundang.",
  },
});

const invitedMessage = defineMessage<{ email: string; date: string }>({
  id: "staff.access.invitedText",
  defaultMessage: "Undangan dikirim ke {email}, berlaku sampai {date}.",
});

type AccessSectionProps = {
  profile: Staff;
  /** What to call the person in a sentence. */
  name: string;
  /** Undefined while nobody can tell. */
  invitations: Invitation[] | undefined;
  /** False for somebody who may not change the person. */
  isEditable: boolean;
  /** Why nobody can be invited now. */
  unavailableReason: string | undefined;
  onInvite: () => void;
  titleRef: Ref<HTMLHeadingElement>;
};

export function AccessSection({
  profile,
  name,
  invitations,
  isEditable,
  unavailableReason,
  onInvite,
  titleRef,
}: AccessSectionProps) {
  const intl = useIntl();
  const invitation = invitationOf(profile, invitations);
  const hasBadge = profile.hasBackOfficeAccess || invitation !== undefined;
  const canInvite =
    isEditable && profile.isActive && invitations !== undefined && !hasBadge;
  const badge = <AccessBadge profile={profile} invitations={invitations} />;
  return (
    <DetailsSection
      title={intl.formatMessage(messages.title)}
      titleRef={titleRef}
      actions={
        canInvite && (
          <Button
            variant="secondary"
            size="small"
            icon={<EnvelopeSimpleIcon />}
            unavailableReason={unavailableReason}
            onPress={onInvite}
          >
            <FormattedMessage {...messages.invite} />
          </Button>
        )
      }
    >
      {hasBadge && <div>{badge}</div>}
      <DetailsText>{renderText()}</DetailsText>
    </DetailsSection>
  );

  function renderText() {
    if (invitation) {
      return (
        <FormattedMessage
          {...invitedMessage}
          values={{
            email: invitation.email,
            date: intl.formatDate(invitation.expiresAt, { dateStyle: "long" }),
          }}
        />
      );
    }
    const message = textMessage();
    return message ? (
      <FormattedMessage {...message} values={{ name }} />
    ) : (
      badge
    );
  }

  function textMessage() {
    if (profile.hasBackOfficeAccess) {
      return profile.isActive
        ? messagesWithName.hasAccess
        : messagesWithName.hasStopped;
    }
    if (canInvite) return messagesWithName.notInvited;
    return isEditable && !profile.isActive
      ? messagesWithName.notActive
      : undefined;
  }
}
