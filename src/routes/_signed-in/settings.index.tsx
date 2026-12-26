import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_signed-in/settings/")({
  // The one part that everybody with this page may open.
  beforeLoad: () => {
    redirect({ to: "/settings/business", throw: true });
  },
});
