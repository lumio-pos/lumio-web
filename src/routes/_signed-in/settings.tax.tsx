import { createFileRoute } from "@tanstack/react-router";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import {
  canOpenPart,
  settingsParts,
} from "../../features/settings/settings-parts.ts";
import { TaxPage } from "../../features/settings/tax-page.tsx";

export const Route = createFileRoute("/_signed-in/settings/tax")({
  component: TaxRoute,
});

function TaxRoute() {
  const session = useSession();
  if (!session) return null;
  const { tax } = settingsParts;
  return canOpenPart(session, tax) ? (
    <TaxPage session={session} />
  ) : (
    <NoAccessPage name={tax.name} />
  );
}
