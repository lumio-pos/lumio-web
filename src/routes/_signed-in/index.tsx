import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "../../features/auth/session.ts";
import { HomePage } from "../../features/home/home-page.tsx";

export const Route = createFileRoute("/_signed-in/")({
  component: HomeRoute,
});

function HomeRoute() {
  const session = useSession();
  return session && <HomePage session={session} />;
}
