import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "../components/layout/app-shell.tsx";
import { Sidebar } from "../components/layout/sidebar.tsx";
import { PagePending } from "../components/page-pending.tsx";
import { FailureBanner } from "../features/auth/components/failure-banner.tsx";
import { SessionCheckFailed } from "../features/auth/session-check.tsx";
import { requireSession, useSession } from "../features/auth/session.ts";
import { useSignOut } from "../features/auth/use-sign-out.ts";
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
  const { signOut, isSigningOut, error } = useSignOut();
  // Until the sign-in page shows. The open page goes away too, because each of
  // its parts would ask the API again at the next render, without a session.
  if (session === undefined) return <PagePending />;

  const items = navigation.filter(({ permissions }) =>
    permissions.every((permission) => session.permissions.includes(permission)),
  );
  return (
    <AppShell
      sidebar={
        <Sidebar
          items={items}
          userName={session.email}
          roleName={session.role.name}
          isSigningOut={isSigningOut}
          onSignOut={signOut}
        />
      }
      banner={<FailureBanner error={error} />}
    >
      {/* Another account starts with a new page. */}
      <Outlet key={session.accountId} />
    </AppShell>
  );
}
