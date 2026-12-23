import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { FailureBanner } from "../components/failure-banner.tsx";
import { useSession } from "../session.ts";
import { useSignOut } from "../use-sign-out.ts";

const messages = defineMessages({
  documentTitle: { id: "auth.start.documentTitle", defaultMessage: "Lumio" },
  title: { id: "auth.start.title", defaultMessage: "Kamu sudah masuk" },
  signOut: { id: "auth.start.signOut", defaultMessage: "Keluar" },
});

type StartPageProps = { sessionOnArrival: Session };

export function StartPage({ sessionOnArrival }: StartPageProps) {
  const intl = useIntl();
  const liveSession = useSession();
  const session = liveSession ?? sessionOnArrival;
  const { signOut, isSigningOut, error } = useSignOut();

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
        banner={<FailureBanner error={error} />}
      >
        <span>{session.email}</span>
        <br />
        <span>{session.role.name}</span>
      </AuthHeading>
      <Button
        variant="secondary"
        isFullWidth
        // Until the sign-in page shows.
        isPending={isSigningOut || liveSession === undefined}
        onPress={signOut}
      >
        <FormattedMessage {...messages.signOut} />
      </Button>
    </AuthLayout>
  );
}
