import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "../../features/auth/session.ts";
import { RolesPage } from "../../features/roles/roles-page.tsx";

export const Route = createFileRoute("/_signed-in/roles/")({
  component: RolesRoute,
});

function RolesRoute() {
  const session = useSession();
  return session && <RolesPage session={session} />;
}
