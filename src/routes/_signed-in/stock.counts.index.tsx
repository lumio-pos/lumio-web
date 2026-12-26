import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { CountsPage } from "../../features/stock/counts-page.tsx";
import type { CountFilters } from "../../features/stock/stock-queries.ts";
import { dateParam, idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/stock/counts/")({
  validateSearch: v.object({
    outletId: idParam,
    from: dateParam,
    to: dateParam,
  }),
  component: CountsRoute,
});

function CountsRoute() {
  const session = useSession();
  const { outletId, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const change = (changes: CountFilters & { outletId?: string }) =>
    void navigate({
      search: (last) => ({ ...last, ...changes }),
      replace: true,
      resetScroll: false,
    });
  return (
    session && (
      <CountsPage
        session={session}
        outletId={outletId}
        filters={filters}
        onOutletChange={(id) => change({ outletId: id })}
        onFilterChange={change}
      />
    )
  );
}
