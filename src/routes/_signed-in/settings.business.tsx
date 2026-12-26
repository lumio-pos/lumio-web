import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "../../features/auth/session.ts";
import { BusinessPage } from "../../features/settings/business-page.tsx";

export const Route = createFileRoute("/_signed-in/settings/business")({
  component: BusinessRoute,
});

function BusinessRoute() {
  const session = useSession();
  return session && <BusinessPage session={session} />;
}
