import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { ReceiptPage } from "../../features/settings/receipt-page.tsx";
import {
  canOpenPart,
  settingsParts,
} from "../../features/settings/settings-parts.ts";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/settings/receipt")({
  validateSearch: v.object({ outletId: idParam }),
  component: ReceiptRoute,
});

function ReceiptRoute() {
  const session = useSession();
  const { outletId } = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  const { receipt } = settingsParts;
  return canOpenPart(session, receipt) ? (
    <ReceiptPage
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
    <NoAccessPage name={receipt.name} />
  );
}
