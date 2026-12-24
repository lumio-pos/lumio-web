import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { type RefObject, useLayoutEffect, useRef } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import type {
  Invitation,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsButton } from "./details-button.tsx";
import { invitationOf } from "./invitations.ts";
import { AccessBadge } from "./staff-badges.tsx";

const messages = defineMessages({
  title: { id: "staff.access.title", defaultMessage: "Akses back office" },
  invite: { id: "staff.access.invite", defaultMessage: "Undang" },
  sendAgain: { id: "staff.access.sendAgain", defaultMessage: "Kirim ulang" },
  cancel: { id: "staff.access.cancel", defaultMessage: "Batalkan undangan" },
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
  /** What is on its way for the invitation. */
  running: "send" | "cancel" | undefined;
  onInvite: () => void;
  onSendAgain: (invitation: Invitation) => void;
  onCancel: (invitation: Invitation) => void;
  titleRef: RefObject<HTMLHeadingElement | null>;
};

export function AccessSection({
  profile,
  name,
  invitations,
  isEditable,
  unavailableReason,
  running,
  onInvite,
  onSendAgain,
  onCancel,
  titleRef,
}: AccessSectionProps) {
  const intl = useIntl();
  const invitation = invitationOf(profile, invitations);
  const hasBadge = profile.hasBackOfficeAccess || invitation !== undefined;
  const canInvite =
    isEditable && profile.isActive && invitations !== undefined && !hasBadge;
  const badge = <AccessBadge profile={profile} invitations={invitations} />;

  // Its buttons go with the invitation, and one of them can have the focus. The
  // title takes it before the drawer does.
  const isInvited = invitation !== undefined;
  const wasInvited = useRef(isInvited);
  useLayoutEffect(() => {
    if (wasInvited.current && document.activeElement === document.body) {
      titleRef.current?.focus({ preventScroll: true });
    }
    wasInvited.current = isInvited;
  }, [isInvited, titleRef]);

  return (
    <DetailsSection
      title={intl.formatMessage(messages.title)}
      titleRef={titleRef}
      actions={renderActions()}
    >
      {hasBadge && <div>{badge}</div>}
      <DetailsText>{renderText()}</DetailsText>
    </DetailsSection>
  );

  function renderActions() {
    if (canInvite) {
      return (
        <DetailsButton
          variant="secondary"
          icon={<EnvelopeSimpleIcon />}
          unavailableReason={unavailableReason}
          onPress={onInvite}
        >
          <FormattedMessage {...messages.invite} />
        </DetailsButton>
      );
    }
    if (!isEditable || !invitation) return undefined;
    return (
      <>
        <DetailsButton
          variant="secondary"
          icon={<EnvelopeSimpleIcon />}
          isPending={running === "send"}
          unavailableReason={unavailableReason}
          onPress={() => onSendAgain(invitation)}
        >
          <FormattedMessage {...messages.sendAgain} />
        </DetailsButton>
        <DetailsButton
          variant="ghost"
          isPending={running === "cancel"}
          onPress={() => onCancel(invitation)}
        >
          <FormattedMessage {...messages.cancel} />
        </DetailsButton>
      </>
    );
  }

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
