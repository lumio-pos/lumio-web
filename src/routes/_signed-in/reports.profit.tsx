import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { ProfitPage } from "../../features/reports/profit/profit-page.tsx";
import { tabsFor } from "../../features/reports/report-tabs.ts";
import { reportParams } from "../../features/reports/report-view.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/profit")({
  validateSearch: v.object(reportParams),
  component: ProfitRoute,
});

function ProfitRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!tabsFor(session).some(({ id }) => id === "profit")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <ProfitPage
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
