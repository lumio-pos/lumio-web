import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "../../features/account/account-page.tsx";
import { useSession } from "../../features/auth/session.ts";

export const Route = createFileRoute("/_signed-in/account")({
  component: AccountRoute,
});

function AccountRoute() {
  const session = useSession();
  return session && <AccountPage session={session} />;
}
