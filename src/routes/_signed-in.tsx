import {
  CatchBoundary,
  createFileRoute,
  Outlet,
  useMatches,
} from "@tanstack/react-router";
import { AppShell } from "../components/layout/app-shell.tsx";
import { NoAccessPage } from "../components/layout/no-access-page.tsx";
import { PageCrashed } from "../components/layout/page-crashed.tsx";
import { Sidebar } from "../components/layout/sidebar.tsx";
import { PagePending } from "../components/page-pending.tsx";
import { FailureBanner } from "../features/auth/components/failure-banner.tsx";
import { SessionCheckFailed } from "../features/auth/session-check.tsx";
import { requireSession, useSession } from "../features/auth/session.ts";
import { useSignOut } from "../features/auth/use-sign-out.ts";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { useBusinessName, useDisplayName } from "../lib/display-name.ts";
import { navigation } from "./-navigation.ts";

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
  // From the end of the session until the sign-in page shows, nothing that
  // reads the API may stay: it would ask again at its next render.
  return session ? (
    // Another account starts with a new shell and a new page.
    <Shell key={session.accountId} session={session} />
  ) : (
    <PagePending />
  );
}

function Shell({ session }: { session: Session }) {
  const { signOut, isSigningOut, error } = useSignOut();
  const businessName = useBusinessName();
  const { displayName, isLoading } = useDisplayName(session);
  // Not the location, which changes before the page does.
  const match = useMatches({ select: (matches) => matches.at(-1) });
  const items = navigation.filter(({ permissions }) =>
    permissions.every((permission) => session.permissions.includes(permission)),
  );
  const page = navigation.find(({ to }) => to === match?.pathname);
  return (
    <AppShell
      sidebar={
        <Sidebar
          items={items}
          businessName={businessName}
          userName={displayName ?? session.email}
          isNameLoading={isLoading}
          roleName={session.role.name}
          isSigningOut={isSigningOut}
          onSignOut={signOut}
        />
      }
      banner={<FailureBanner error={error} />}
    >
      {page && !items.includes(page) ? (
        <NoAccessPage name={page.name} />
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
