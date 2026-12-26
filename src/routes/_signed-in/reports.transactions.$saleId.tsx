import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import {
  ReceiptNotFoundPage,
  ReceiptPage,
} from "../../features/reports/transactions/receipt-page.tsx";
import { idParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute(
  "/_signed-in/reports/transactions/$saleId",
)({
  component: ReceiptRoute,
});

function ReceiptRoute() {
  const session = useSession();
  const { saleId } = Route.useParams();
  const id = v.parse(idParam, saleId);
  if (!session) return null;
  if (!session.permissions.includes("sales.view")) {
    return <NoAccessPage name={item.name} />;
  }
  // No sale has such an id, and the API would refuse the request.
  if (id === undefined) return <ReceiptNotFoundPage />;
  // Nothing of one receipt may stay when Back leads to another one.
  return <ReceiptPage key={id} session={session} saleId={id} />;
}
