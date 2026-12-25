import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { ExpensesPage } from "../../features/reports/expenses/expenses-page.tsx";
import { tabsFor } from "../../features/reports/report-tabs.ts";
import { reportParams } from "../../features/reports/report-view.ts";
import { pageParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/expenses")({
  validateSearch: v.object({ ...reportParams, page: pageParam }),
  component: ExpensesRoute,
});

function ExpensesRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!tabsFor(session).some(({ id }) => id === "expenses")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <ExpensesPage
      session={session}
      filters={filters}
      onFilterChange={(changes) =>
        void navigate({
          // Other dates and outlets start at the first page.
          search: (last) => ({ ...last, page: undefined, ...changes }),
          replace: true,
          // After a save the form is still there. Before it, it covers the filters.
          ignoreBlocker: true,
          resetScroll: false,
        })
      }
    />
  );
}
