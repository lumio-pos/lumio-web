import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { DevicesPage } from "../../features/devices/devices-page.tsx";
import { choiceParam, idParam, pageParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/devices")({
  validateSearch: v.object({
    outletId: idParam,
    status: choiceParam("active", "locked", "revoked"),
    page: pageParam,
  }),
  component: DevicesRoute,
});

function DevicesRoute() {
  const session = useSession();
  const { page = 1, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <DevicesPage
        session={session}
        filters={filters}
        onFilterChange={(changes) =>
          void navigate({
            // Another filter starts at the first page.
            search: (last) => ({ ...last, page: undefined, ...changes }),
            replace: true,
            resetScroll: false,
          })
        }
        page={page}
        onPageChange={(next) =>
          void navigate({
            search: (last) => ({
              ...last,
              page: next === 1 ? undefined : next,
            }),
            replace: true,
            resetScroll: false,
          })
        }
      />
    )
  );
}
