import { createFileRoute } from "@tanstack/react-router";
import { AcceptInvitationPage } from "../features/auth/invitation/accept-invitation-page.tsx";

export const Route = createFileRoute("/accept-invitation")({
  component: AcceptInvitationPage,
});
