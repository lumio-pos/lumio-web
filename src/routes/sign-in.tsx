import { createFileRoute } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../components/document-title.tsx";
import { useLeaveWhenSignedIn } from "../features/auth/session.ts";
import { useSignInNotice } from "../features/auth/sign-in-notice.ts";

const messages = defineMessages({
  documentTitle: {
    id: "auth.signIn.documentTitle",
    defaultMessage: "Masuk · Lumio",
  },
  title: { id: "auth.signIn.title", defaultMessage: "Masuk ke Lumio" },
});

export const Route = createFileRoute("/sign-in")({
  component: SignInPage,
});

function SignInPage() {
  const intl = useIntl();
  const notice = useSignInNotice();
  useLeaveWhenSignedIn({ enabled: notice === undefined });

  return (
    <main>
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <h1 className="lumio-text-headline">
        <FormattedMessage {...messages.title} />
      </h1>
    </main>
  );
}
