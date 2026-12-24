import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { OptionGroupsPage } from "../../features/products/option-groups-page.tsx";
import { choiceParam, pageParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/products/option-groups")({
  validateSearch: v.object({
    status: choiceParam("active", "archived"),
    page: pageParam,
  }),
  component: OptionGroupsRoute,
});

function OptionGroupsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <OptionGroupsPage
        session={session}
        filters={filters}
        onFilterChange={(changes) =>
          void navigate({
            // A new filter starts at the first page.
            search: (last) => ({ ...last, page: undefined, ...changes }),
            replace: true,
            resetScroll: false,
            // A form that has just been saved is still there when this takes off
            // the filter, and would ask whether to lose its input.
            ignoreBlocker: true,
          })
        }
      />
    )
  );
}
