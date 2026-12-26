import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import {
  canOpenPart,
  settingsParts,
} from "../../features/settings/settings-parts.ts";
import { SupportAccessClosed } from "../../features/settings/support-access/support-access-closed.tsx";
import { SupportAccessPage } from "../../features/settings/support-access/support-access-page.tsx";
import { useCloseRecord } from "../../lib/record-in-address.ts";
import { idParam, pageParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/settings/support-access")({
  validateSearch: v.object({ page: pageParam, requestId: idParam }),
  component: SupportAccessRoute,
});

function SupportAccessRoute() {
  const session = useSession();
  const { page = 1, requestId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const change = (changes: Partial<ReturnType<typeof Route.useSearch>>) =>
    void navigate({
      search: (last) => ({ ...last, ...changes }),
      replace: true,
      resetScroll: false,
    });
  const closeDetails = useCloseRecord(() => change({ requestId: undefined }));
  if (!session) return null;
  return canOpenPart(session, settingsParts.support) ? (
    <SupportAccessPage
      session={session}
      page={page}
      onPageChange={(next) => change({ page: next === 1 ? undefined : next })}
      requestId={requestId}
      onDetailsClose={closeDetails}
    />
  ) : (
    <SupportAccessClosed session={session} />
  );
}
