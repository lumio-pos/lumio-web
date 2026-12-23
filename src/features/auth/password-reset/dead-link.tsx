import { ArrowLeftIcon } from "@phosphor-icons/react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "auth.resetPassword.deadLink.documentTitle",
    defaultMessage: "Link sudah tidak berlaku · Lumio",
  },
  title: {
    id: "auth.resetPassword.deadLink.title",
    defaultMessage: "Link sudah tidak berlaku",
  },
  intro: {
    id: "auth.resetPassword.deadLink.intro",
    defaultMessage:
      "Link untuk membuat kata sandi baru hanya berlaku 30 menit dan sekali pakai. Minta link baru untuk lanjut.",
  },
  newLink: {
    id: "auth.resetPassword.deadLink.newLink",
    defaultMessage: "Minta link baru",
  },
  back: {
    id: "auth.resetPassword.deadLink.back",
    defaultMessage: "Kembali ke halaman masuk",
  },
});

export function DeadLink() {
  const intl = useIntl();
  return (
    <>
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading title={intl.formatMessage(messages.title)}>
        <FormattedMessage {...messages.intro} />
      </AuthHeading>
      {/* Both links replace the dead one, so Back does not open its form again. */}
      <ButtonLink to="/forgot-password" replace isFullWidth>
        <FormattedMessage {...messages.newLink} />
      </ButtonLink>
      <div className={formStyles.row}>
        <ButtonLink
          to="/sign-in"
          replace
          variant="ghost"
          size="small"
          icon={<ArrowLeftIcon />}
        >
          <FormattedMessage {...messages.back} />
        </ButtonLink>
      </div>
    </>
  );
}
