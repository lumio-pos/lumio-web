import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { ApiError } from "../../../lib/api/request.ts";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { FailureBanner } from "../components/failure-banner.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "auth.sessionCheck.documentTitle",
    defaultMessage: "Lumio",
  },
  failedTitle: {
    id: "auth.sessionCheck.failedTitle",
    defaultMessage: "Lumio belum bisa dibuka",
  },
  failedIntro: {
    id: "auth.sessionCheck.failedIntro",
    defaultMessage: "Kami belum bisa mengecek apakah kamu sudah masuk.",
  },
  retry: { id: "auth.sessionCheck.retry", defaultMessage: "Coba lagi" },
});

export function SessionCheckFailed({ error }: ErrorComponentProps) {
  const intl = useIntl();
  const router = useRouter();
  // A page that broke is not a failed check. The root route shows that one.
  if (!(error instanceof ApiError)) throw error;

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.failedTitle)}
        banner={<FailureBanner error={error} />}
      >
        <FormattedMessage {...messages.failedIntro} />
      </AuthHeading>
      <Button isFullWidth onPress={() => void router.invalidate()}>
        <FormattedMessage {...messages.retry} />
      </Button>
    </AuthLayout>
  );
}
