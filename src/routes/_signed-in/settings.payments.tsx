import { createFileRoute } from "@tanstack/react-router";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { PaymentsPage } from "../../features/settings/payments-page.tsx";
import {
  canOpenPart,
  settingsParts,
} from "../../features/settings/settings-parts.ts";

export const Route = createFileRoute("/_signed-in/settings/payments")({
  component: PaymentsRoute,
});

function PaymentsRoute() {
  const session = useSession();
  if (!session) return null;
  const { payments } = settingsParts;
  return canOpenPart(session, payments) ? (
    <PaymentsPage session={session} />
  ) : (
    <NoAccessPage name={payments.name} />
  );
}
