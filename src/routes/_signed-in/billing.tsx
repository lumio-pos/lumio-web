import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { BillingPage } from "../../features/billing/billing-page.tsx";
import { opensRecord, useCloseRecord } from "../../lib/record-in-address.ts";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/billing")({
  validateSearch: v.object({ invoiceId: idParam }),
  component: BillingRoute,
});

function BillingRoute() {
  const session = useSession();
  const { invoiceId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const closeInvoice = useCloseRecord(
    () =>
      void navigate({
        search: { invoiceId: undefined },
        replace: true,
        resetScroll: false,
      }),
  );
  return (
    session && (
      <BillingPage
        session={session}
        invoiceId={invoiceId}
        onInvoiceOpen={(id) =>
          void navigate({ search: { invoiceId: id }, ...opensRecord })
        }
        onInvoiceClose={closeInvoice}
      />
    )
  );
}
