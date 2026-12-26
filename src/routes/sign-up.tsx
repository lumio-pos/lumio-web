import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SignUpFlowProvider } from "../features/auth/sign-up/sign-up-flow.tsx";

export const Route = createFileRoute("/sign-up")({
  component: SignUpLayout,
});

function SignUpLayout() {
  return (
    <SignUpFlowProvider>
      <Outlet />
    </SignUpFlowProvider>
  );
}
