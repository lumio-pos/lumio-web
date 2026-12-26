import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { ActivityPage } from "../../features/settings/activity/activity-page.tsx";
import {
  actionNames,
  dataNames,
} from "../../features/settings/activity/entry-actions.ts";
import { saleAction } from "../../features/settings/activity/log-query.ts";
import {
  canOpenPart,
  settingsParts,
} from "../../features/settings/settings-parts.ts";
import { useCloseRecord } from "../../lib/record-in-address.ts";
import { choiceParam, dateParam, idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/settings/activity")({
  validateSearch: v.object({
    from: dateParam,
    to: dateParam,
    staffId: idParam,
    deviceId: idParam,
    entityType: choiceParam(...dataNames),
    action: choiceParam(...actionNames),
    excludeAction: choiceParam(saleAction),
    entityId: idParam,
    eventId: idParam,
  }),
  component: ActivityRoute,
});

function ActivityRoute() {
  const session = useSession();
  const { eventId, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const change = (changes: Partial<ReturnType<typeof Route.useSearch>>) =>
    void navigate({
      search: (last) => ({ ...last, ...changes }),
      replace: true,
      resetScroll: false,
    });
  const closeDetails = useCloseRecord(() => change({ eventId: undefined }));
  if (!session) return null;
  const { activity } = settingsParts;
  return canOpenPart(session, activity) ? (
    <ActivityPage
      session={session}
      filters={filters}
      // Otherwise the entry of the address could still open, above another list.
      onFilterChange={(next) => change({ ...next, eventId: undefined })}
      onFilterReplace={(next) => void navigate({ search: next, replace: true })}
      eventId={eventId}
      onDetailsClose={closeDetails}
    />
  ) : (
    <NoAccessPage name={activity.name} />
  );
}
