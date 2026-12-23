import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { AuthHeading } from "../components/auth-heading.tsx";

const messages = defineMessages({
  linkNotValidDocumentTitle: {
    id: "auth.invitation.linkNotValid.documentTitle",
    defaultMessage: "Undangan sudah tidak berlaku · Lumio",
  },
  linkNotValidTitle: {
    id: "auth.invitation.linkNotValid.title",
    defaultMessage: "Undangan sudah tidak berlaku",
  },
  linkNotValidIntro: {
    id: "auth.invitation.linkNotValid.intro",
    defaultMessage:
      "Undangan berlaku 7 hari dan hanya bisa dipakai sekali. Minta pemilik atau manajer mengirim undangan baru.",
  },
  emailTakenDocumentTitle: {
    id: "auth.invitation.emailTaken.documentTitle",
    defaultMessage: "Email ini sudah punya akun · Lumio",
  },
  emailTakenTitle: {
    id: "auth.invitation.emailTaken.title",
    defaultMessage: "Email ini sudah punya akun",
  },
  emailTakenIntro: {
    id: "auth.invitation.emailTaken.intro",
    defaultMessage:
      "Satu akun hanya untuk satu usaha. Minta pemilik atau manajer mengundang email lain.",
  },
  toSignIn: {
    id: "auth.invitation.toSignIn",
    defaultMessage: "Ke halaman masuk",
  },
});

const reasons = {
  "link-not-valid": {
    documentTitle: messages.linkNotValidDocumentTitle,
    title: messages.linkNotValidTitle,
    intro: messages.linkNotValidIntro,
  },
  "email-taken": {
    documentTitle: messages.emailTakenDocumentTitle,
    title: messages.emailTakenTitle,
    intro: messages.emailTakenIntro,
  },
};

export type RefusalReason = keyof typeof reasons;

export function RefusedInvitation({ reason }: { reason: RefusalReason }) {
  const intl = useIntl();
  const { documentTitle, title, intro } = reasons[reason];
  return (
    <>
      <DocumentTitle>{intl.formatMessage(documentTitle)}</DocumentTitle>
      <AuthHeading title={intl.formatMessage(title)}>
        <FormattedMessage {...intro} />
      </AuthHeading>
      {/* Replaces the refused link, so Back does not open its form again. */}
      <ButtonLink to="/sign-in" replace variant="secondary" isFullWidth>
        <FormattedMessage {...messages.toSignIn} />
      </ButtonLink>
    </>
  );
}
