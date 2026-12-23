import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ForgotPasswordFlow } from "../features/auth/password-reset/forgot-password-flow.tsx";

export const Route = createFileRoute("/forgot-password")({
  component: () => (
    <ForgotPasswordFlow>
      <Outlet />
    </ForgotPasswordFlow>
  ),
});
