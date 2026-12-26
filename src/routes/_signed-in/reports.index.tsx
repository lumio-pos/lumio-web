import { createFileRoute, redirect } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { sessionQuery, useSession } from "../../features/auth/session.ts";
import { tabsFor } from "../../features/reports/report-tabs.ts";
import { reportParams } from "../../features/reports/report-view.ts";
import { SalesPage } from "../../features/reports/sales-page.tsx";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/")({
  validateSearch: v.object(reportParams),
  // The sidebar leads here, also for a role without this tab. Not in the page,
  // where a person whose role changes would leave the tab without a word.
  beforeLoad: ({ context }) => {
    const session = context.queryClient.getQueryData(sessionQuery.queryKey);
    const firstTab = session && tabsFor(session).at(0);
    if (firstTab && firstTab.to !== "/reports") {
      redirect({ to: firstTab.to, search: true, throw: true });
    }
  },
  component: SalesRoute,
});

function SalesRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("reports.view")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <SalesPage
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
