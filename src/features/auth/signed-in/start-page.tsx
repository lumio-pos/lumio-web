import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { getDeleteSessionMutationKey } from "../../../lib/api/generated/endpoints.ts";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { FailureBanner } from "../components/failure-banner.tsx";
import { forgetSession, sessionQuery, signOut } from "../session.ts";

const messages = defineMessages({
  documentTitle: { id: "auth.start.documentTitle", defaultMessage: "Lumio" },
  title: { id: "auth.start.title", defaultMessage: "Kamu sudah masuk" },
  signOut: { id: "auth.start.signOut", defaultMessage: "Keluar" },
});

// The session-ended handler of the router looks for this key.
const mutationKey = getDeleteSessionMutationKey();

type StartPageProps = { sessionOnArrival: Session };

export function StartPage({ sessionOnArrival }: StartPageProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const router = useRouter();
  // The cache is empty from the end of the session until the sign-in page shows,
  // and that page reads the session again. This one must not do it too.
  const { data: liveSession } = useQuery({
    ...sessionQuery,
    enabled: ({ state }) => state.data !== undefined,
  });
  const session = liveSession ?? sessionOnArrival;
  const signingOut = useMutation({
    mutationKey,
    mutationFn: signOut,
    onMutate: () => session.csrfToken,
    // Also runs when the person left this page before the answer. By then the
    // next person may have signed in, and that session stays.
    onSuccess: (_result, _variables, endedToken) => {
      const current = queryClient.getQueryData(sessionQuery.queryKey);
      if (current?.csrfToken !== endedToken) return;
      forgetSession(queryClient);
      const isBehindSignIn = router.state.matches.some(
        ({ routeId }) => routeId === "/_signed-in",
      );
      if (isBehindSignIn) {
        void router.navigate({ to: "/sign-in", replace: true });
      }
    },
  });
  // Not signingOut.isPending: a sign-out of an earlier visit may still run.
  const isSigningOut = useIsMutating({ mutationKey }) > 0;

  function handleSignOut() {
    // The button is pending only after the next render, and a quick second
    // press comes before it.
    if (queryClient.isMutating({ mutationKey }) > 0) return;
    signingOut.mutate();
  }

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
        banner={<FailureBanner error={signingOut.error} />}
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
        onPress={handleSignOut}
      >
        <FormattedMessage {...messages.signOut} />
      </Button>
    </AuthLayout>
  );
}
