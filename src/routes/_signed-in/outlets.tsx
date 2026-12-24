import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { OutletsPage } from "../../features/outlets/outlets-page.tsx";
import { choiceParam, idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/outlets")({
  validateSearch: v.object({
    status: choiceParam("active", "archived"),
    legalEntityId: idParam,
  }),
  component: OutletsRoute,
});

function OutletsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <OutletsPage
        session={session}
        filters={filters}
        onFilterChange={(changes) =>
          void navigate({
            search: (last) => ({ ...last, ...changes }),
            replace: true,
            resetScroll: false,
            // A form that has just been saved is still there when this clears
            // the filters, and would ask whether to lose its input.
            ignoreBlocker: true,
          })
        }
      />
    )
  );
}
