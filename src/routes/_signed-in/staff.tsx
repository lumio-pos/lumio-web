import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { StaffPage } from "../../features/staff/staff-page.tsx";
import { useCloseRecord } from "../../lib/record-in-address.ts";
import { choiceParam, idParam, pageParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/staff")({
  validateSearch: v.object({
    outletId: idParam,
    status: choiceParam("inactive"),
    page: pageParam,
    staffId: idParam,
  }),
  component: StaffRoute,
});

function StaffRoute() {
  const session = useSession();
  const { page = 1, staffId, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const closeDetails = useCloseRecord(
    () =>
      void navigate({
        search: (last) => ({ ...last, staffId: undefined }),
        replace: true,
        resetScroll: false,
        ignoreBlocker: true,
      }),
  );
  return (
    session && (
      <StaffPage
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
        staffId={staffId}
        onDetailsClose={closeDetails}
      />
    )
  );
}
