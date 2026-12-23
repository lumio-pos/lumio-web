import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import type {
  Invitation,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsSection, DetailsText } from "./details-section.tsx";
import { invitationOf } from "./invitations.ts";
import { AccessBadge } from "./staff-badges.tsx";

const titleMessage = defineMessage({
  id: "staff.access.title",
  defaultMessage: "Akses back office",
});
const messages = defineMessages<
  Record<"hasAccess" | "hasStopped", { name: string }>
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
};

export function AccessSection({
  profile,
  name,
  invitations,
}: AccessSectionProps) {
  const intl = useIntl();
  const badge = <AccessBadge profile={profile} invitations={invitations} />;
  const text = renderText();
  return (
    <DetailsSection title={intl.formatMessage(titleMessage)}>
      {text ? (
        <>
          <div>{badge}</div>
          <DetailsText>{text}</DetailsText>
        </>
      ) : (
        <DetailsText>{badge}</DetailsText>
      )}
    </DetailsSection>
  );

  function renderText() {
    if (profile.hasBackOfficeAccess) {
      return (
        <FormattedMessage
          {...(profile.isActive ? messages.hasAccess : messages.hasStopped)}
          values={{ name }}
        />
      );
    }
    const invitation = invitationOf(profile, invitations);
    return (
      invitation && (
        <FormattedMessage
          {...invitedMessage}
          values={{
            email: invitation.email,
            date: intl.formatDate(invitation.expiresAt, { dateStyle: "long" }),
          }}
        />
      )
    );
  }
}
