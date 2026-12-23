import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { StockPage } from "../../features/stock/stock-page.tsx";
import type { LevelFilters } from "../../features/stock/stock-queries.ts";
import {
  choiceParam,
  idParam,
  pageParam,
  textParam,
} from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/stock/")({
  validateSearch: v.object({
    outletId: idParam,
    search: textParam,
    status: choiceParam("low", "negative"),
    page: pageParam,
  }),
  component: StockRoute,
});

function StockRoute() {
  const session = useSession();
  const { outletId, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  // A new outlet or filter starts at the first page.
  const change = (changes: LevelFilters & { outletId?: string }) =>
    void navigate({
      search: (last) => ({ ...last, page: undefined, ...changes }),
      replace: true,
      resetScroll: false,
    });
  return (
    session && (
      <StockPage
        session={session}
        outletId={outletId}
        filters={filters}
        onOutletChange={(id) => change({ outletId: id })}
        onFilterChange={change}
      />
    )
  );
}
