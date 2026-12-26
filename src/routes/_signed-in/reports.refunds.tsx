import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { RefundsPage } from "../../features/reports/refunds/refunds-page.tsx";
import { reportParams } from "../../features/reports/report-view.ts";
import {
  refundReasons,
  tenderKinds,
} from "../../features/reports/transactions/labels.ts";
import { choiceParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/refunds")({
  validateSearch: v.object({
    ...reportParams,
    reason: choiceParam(...refundReasons),
    method: choiceParam(...tenderKinds),
  }),
  component: RefundsRoute,
});

function RefundsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("sales.view")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <RefundsPage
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
