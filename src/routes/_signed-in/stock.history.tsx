import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { HistoryPage } from "../../features/stock/history-page.tsx";
import { movementTypes } from "../../features/stock/movement-types.ts";
import type { HistoryFilters } from "../../features/stock/stock-queries.ts";
import { choiceParam, dateParam, idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/stock/history")({
  validateSearch: v.object({
    outletId: idParam,
    itemId: idParam,
    type: choiceParam(...movementTypes),
    from: dateParam,
    to: dateParam,
  }),
  component: HistoryRoute,
});

function HistoryRoute() {
  const session = useSession();
  const { outletId, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const change = (changes: HistoryFilters & { outletId?: string }) =>
    void navigate({
      search: (last) => ({ ...last, ...changes }),
      replace: true,
      resetScroll: false,
    });
  return (
    session && (
      <HistoryPage
        session={session}
        outletId={outletId}
        filters={filters}
        onOutletChange={(id) => change({ outletId: id })}
        onFilterChange={change}
      />
    )
  );
}
