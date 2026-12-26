import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { ItemSalesPage } from "../../features/reports/item-sales-page.tsx";
import { reportParams } from "../../features/reports/report-view.ts";
import { pageParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/items")({
  validateSearch: v.object({ ...reportParams, page: pageParam }),
  component: ItemSalesRoute,
});

function ItemSalesRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("reports.view")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <ItemSalesPage
      session={session}
      filters={filters}
      onFilterChange={(changes) =>
        void navigate({
          // Other dates and outlets start at the first page.
          search: (last) => ({ ...last, page: undefined, ...changes }),
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
