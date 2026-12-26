import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import {
  type CashFilters,
  CashRecordsPage,
} from "../../features/reports/cash/cash-records-page.tsx";
import { CashSummaryPage } from "../../features/reports/cash/cash-summary-page.tsx";
import { reportParams } from "../../features/reports/report-view.ts";
import { pageParam, textParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/cash")({
  // Any word, because a newer API can have reasons that are not known here.
  validateSearch: v.object({
    ...reportParams,
    reason: textParam,
    page: pageParam,
  }),
  component: CashRoute,
});

function CashRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("reports.view")) {
    return <NoAccessPage name={item.name} />;
  }
  const { reason } = filters;
  if (reason === undefined) {
    return (
      <CashSummaryPage
        session={session}
        filters={filters}
        onFilterChange={changeFilters}
      />
    );
  }
  return (
    <CashRecordsPage
      // Nothing of one reason may stay when Back leads to another one.
      key={reason}
      session={session}
      reason={reason}
      filters={filters}
      onFilterChange={changeFilters}
    />
  );

  function changeFilters(changes: CashFilters) {
    void navigate({
      // Other dates and outlets start at the first page.
      search: (last) => ({ ...last, page: undefined, ...changes }),
      replace: true,
      resetScroll: false,
    });
  }
}
