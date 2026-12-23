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
  const change = (changes: Partial<ReturnType<typeof Route.useSearch>>) =>
    void navigate({
      search: (last) => ({ ...last, ...changes }),
      replace: true,
      resetScroll: false,
      // The page stays, and with it a form above it. One that has just been
      // saved is still there, and would ask whether to lose its input.
      ignoreBlocker: true,
    });
  const closeDetails = useCloseRecord(() => change({ staffId: undefined }));
  return (
    session && (
      <StaffPage
        session={session}
        filters={filters}
        // Another filter starts at the first page.
        onFilterChange={(changes) => change({ page: undefined, ...changes })}
        page={page}
        onPageChange={(next) => change({ page: next === 1 ? undefined : next })}
        staffId={staffId}
        onDetailsClose={closeDetails}
      />
    )
  );
}
