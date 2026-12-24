import { createFileRoute, redirect } from "@tanstack/react-router";
import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../components/document-title.tsx";
import { FailureBanner } from "../../components/failure-banner.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { AuthHeading } from "../../features/auth/components/auth-heading.tsx";
import { AuthLayout } from "../../features/auth/components/auth-layout.tsx";
import { sessionQuery, useSession } from "../../features/auth/session.ts";
import { useSignOut } from "../../features/auth/use-sign-out.ts";
import { FirstOutletForm } from "../../features/outlets/first-outlet-form.tsx";
import { needsFirstOutlet } from "../../features/outlets/needs-first-outlet.ts";

const messages = defineMessages({
  documentTitle: {
    id: "outlets.firstOutlet.documentTitle",
    defaultMessage: "Buat outlet pertamamu · Lumio",
  },
  title: {
    id: "outlets.firstOutlet.title",
    defaultMessage: "Buat outlet pertamamu",
  },
  intro: {
    id: "outlets.firstOutlet.intro",
    defaultMessage:
      "Satu langkah lagi sebelum mulai jualan. Outlet lain bisa ditambah nanti.",
  },
  signOut: { id: "outlets.firstOutlet.signOut", defaultMessage: "Keluar" },
});

export const Route = createFileRoute("/_signed-in/first-outlet")({
  beforeLoad: ({ context: { queryClient } }) => {
    const session = queryClient.getQueryData(sessionQuery.queryKey);
    if (session && !needsFirstOutlet(queryClient, session)) {
      redirect({ to: "/", throw: true });
    }
  },
  component: FirstOutletRoute,
});

function FirstOutletRoute() {
  const intl = useIntl();
  const introId = useId();
  const session = useSession();
  const navigate = Route.useNavigate();
  const { signOut, isSigningOut, error } = useSignOut();
  return (
    session && (
      <AuthLayout
        panel="first-outlet"
        headerEnd={
          <Button
            variant="ghost"
            size="small"
            isPending={isSigningOut}
            onPress={signOut}
          >
            <FormattedMessage {...messages.signOut} />
          </Button>
        }
      >
        <DocumentTitle>
          {intl.formatMessage(messages.documentTitle)}
        </DocumentTitle>
        <AuthHeading
          title={intl.formatMessage(messages.title)}
          introId={introId}
          banner={<FailureBanner error={error} />}
        >
          <FormattedMessage {...messages.intro} />
        </AuthHeading>
        <FirstOutletForm
          session={session}
          introId={introId}
          onLeave={() =>
            void navigate({
              to: "/",
              replace: true,
              // What was typed is saved, or the page has no use any more: the
              // first outlet came from elsewhere, or this person cannot add one.
              ignoreBlocker: true,
            })
          }
        />
      </AuthLayout>
    )
  );
}
