import {
  CatchBoundary,
  createFileRoute,
  Outlet,
  useMatches,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FailureBanner } from "../components/failure-banner.tsx";
import { AppShell } from "../components/layout/app-shell.tsx";
import { NoAccessPage } from "../components/layout/no-access-page.tsx";
import { PageCrashed } from "../components/layout/page-crashed.tsx";
import { Sidebar } from "../components/layout/sidebar.tsx";
import { PagePending } from "../components/page-pending.tsx";
import { SessionCheckFailed } from "../features/auth/session-check.tsx";
import { requireSession, useSession } from "../features/auth/session.ts";
import { useSignOut } from "../features/auth/use-sign-out.ts";
import { SubscriptionBanner } from "../features/billing/subscription-banner.tsx";
import {
  canOpenPart,
  settingsParts,
} from "../features/settings/settings-parts.ts";
import { WaitingBanner } from "../features/settings/support-access/waiting-banner.tsx";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { useBusinessName, useDisplayName } from "../lib/display-name.ts";
import { canOpen, navigation, pageAt } from "./-navigation.ts";

export const Route = createFileRoute("/_signed-in")({
  // Keeps the error page in the main bundle. It says that there is no
  // connection, so it cannot be loaded over one.
  codeSplitGroupings: [["component"]],
  beforeLoad: ({ context }) => requireSession(context.queryClient),
  component: SignedInLayout,
  errorComponent: SessionCheckFailed,
});

function SignedInLayout() {
  const session = useSession();
  const accountId = session?.accountId;
  const navigate = useNavigate();
  // The page for the first outlet has no sidebar. Not by the location, which
  // changes before the page does.
  const hasShell = useMatches({
    select: (matches) => matches.at(-1)?.routeId !== "/_signed-in/first-outlet",
  });
  const [addressOwnerId, setAddressOwnerId] = useState(accountId);

  // Another tab can sign in with another account. The address still tells what
  // the last one was looking at, such as a search.
  useEffect(() => {
    if (accountId === undefined || accountId === addressOwnerId) return;
    void navigate({ to: "/", replace: true }).then(() =>
      setAddressOwnerId(accountId),
    );
  }, [accountId, addressOwnerId, navigate]);

  // From the end of the session until the sign-in page shows, nothing that
  // reads the API may stay: it would ask again at its next render.
  if (!session || accountId !== addressOwnerId) return <PagePending />;
  // Another account starts with a new shell and a new page.
  return hasShell ? <Shell key={accountId} session={session} /> : <Outlet />;
}

function Shell({ session }: { session: Session }) {
  const { signOut, isSigningOut, error } = useSignOut();
  const businessName = useBusinessName();
  const { displayName, isLoading } = useDisplayName(session);
  // Not the location, which changes before the page does.
  const match = useMatches({ select: (matches) => matches.at(-1) });
  const items = navigation.filter((item) => canOpen(item, session));
  const page = match && pageAt(match.pathname);
  const isRefused = page !== undefined && !items.includes(page);
  return (
    <AppShell
      sidebar={
        <Sidebar
          items={items}
          businessName={businessName}
          userName={displayName}
          isNameLoading={isLoading}
          email={session.email}
          roleName={session.role.name}
          isSigningOut={isSigningOut}
          onSignOut={signOut}
        />
      }
      banner={
        <>
          <FailureBanner error={error} />
          {/* The page Langganan says it itself, in more words. */}
          {(isRefused || page?.to !== "/billing") && (
            <SubscriptionBanner session={session} />
          )}
          {/* The page of the requests shows them itself. */}
          {match &&
            match.routeId !== "/_signed-in/settings/support-access" &&
            canOpenPart(session, settingsParts.support) && (
              <WaitingBanner key={match.pathname} />
            )}
        </>
      }
    >
      {isRefused ? (
        <NoAccessPage name={page.name} hasNoPages={items.length === 0} />
      ) : (
        <CatchBoundary
          // New at each navigation, also at one to the same page, which loads
          // code that is missing once more.
          getResetKey={() => match}
          errorComponent={PageCrashed}
        >
          <Outlet />
        </CatchBoundary>
      )}
    </AppShell>
  );
}
