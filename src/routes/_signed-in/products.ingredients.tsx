import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { IngredientsPage } from "../../features/products/ingredients-page.tsx";
import { choiceParam, pageParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/products/ingredients")({
  validateSearch: v.object({
    status: choiceParam("active", "archived"),
    page: pageParam,
  }),
  component: IngredientsRoute,
});

function IngredientsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <IngredientsPage
        session={session}
        filters={filters}
        onFilterChange={(changes) =>
          void navigate({
            // A new filter starts at the first page.
            search: (last) => ({ ...last, page: undefined, ...changes }),
            replace: true,
            resetScroll: false,
          })
        }
      />
    )
  );
}
