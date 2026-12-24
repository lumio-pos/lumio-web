import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { reportParams } from "../../features/reports/report-view.ts";
import {
  saleStatuses,
  tenderKinds,
} from "../../features/reports/transactions/labels.ts";
import { TransactionsPage } from "../../features/reports/transactions/transactions-page.tsx";
import { choiceParam, idParam, textParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/transactions/")({
  validateSearch: v.object({
    ...reportParams,
    search: textParam,
    method: choiceParam(...tenderKinds),
    status: choiceParam(...saleStatuses),
    shiftId: idParam,
  }),
  component: TransactionsRoute,
});

function TransactionsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("sales.view")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <TransactionsPage
      session={session}
      filters={filters}
      onFilterChange={(changes) =>
        void navigate({
          search: (last) => ({ ...last, ...changes }),
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
