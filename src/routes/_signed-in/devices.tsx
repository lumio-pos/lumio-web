import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { DevicesPage } from "../../features/devices/devices-page.tsx";
import { useCloseRecord } from "../../lib/record-in-address.ts";
import { choiceParam, idParam, pageParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/devices")({
  validateSearch: v.object({
    outletId: idParam,
    status: choiceParam("active", "locked", "revoked"),
    page: pageParam,
    deviceId: idParam,
  }),
  component: DevicesRoute,
});

function DevicesRoute() {
  const session = useSession();
  const { page = 1, deviceId, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const change = (changes: Partial<ReturnType<typeof Route.useSearch>>) =>
    void navigate({
      search: (last) => ({ ...last, ...changes }),
      replace: true,
      resetScroll: false,
    });
  const closeDetails = useCloseRecord(() => change({ deviceId: undefined }));
  return (
    session && (
      <DevicesPage
        session={session}
        filters={filters}
        // Another filter starts at the first page.
        onFilterChange={(changes) => change({ page: undefined, ...changes })}
        page={page}
        onPageChange={(next) => change({ page: next === 1 ? undefined : next })}
        deviceId={deviceId}
        onDetailsClose={closeDetails}
      />
    )
  );
}
