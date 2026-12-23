import { createFileRoute } from "@tanstack/react-router";
import { StartPage } from "../../features/auth/signed-in/start-page.tsx";

export const Route = createFileRoute("/_signed-in/")({
  component: StartRoute,
});

function StartRoute() {
  const { session } = Route.useRouteContext();
  return <StartPage sessionOnArrival={session} />;
}
