import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { PaymentsPage } from "../../features/settings/payments-page.tsx";
import {
  canOpenPart,
  settingsParts,
} from "../../features/settings/settings-parts.ts";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/settings/payments")({
  validateSearch: v.object({ outletId: idParam }),
  component: PaymentsRoute,
});

function PaymentsRoute() {
  const session = useSession();
  const { outletId } = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  const { payments } = settingsParts;
  return canOpenPart(session, payments) ? (
    <PaymentsPage
      session={session}
      outletId={outletId}
      onOutletChange={(id) =>
        void navigate({
          search: { outletId: id },
          replace: true,
          resetScroll: false,
        })
      }
    />
  ) : (
    <NoAccessPage name={payments.name} />
  );
}
