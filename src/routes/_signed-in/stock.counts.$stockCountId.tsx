import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import {
  CountNotFoundPage,
  CountResultPage,
} from "../../features/stock/count-result-page.tsx";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/stock/counts/$stockCountId")({
  validateSearch: v.object({ outletId: idParam }),
  component: CountResultRoute,
});

function CountResultRoute() {
  const session = useSession();
  const { stockCountId } = Route.useParams();
  const { outletId } = Route.useSearch();
  const countId = v.parse(idParam, stockCountId);
  if (!session) return null;
  // No count has such an id, and the API would refuse the request.
  if (countId === undefined) return <CountNotFoundPage outletId={outletId} />;
  return (
    <CountResultPage
      // Nothing of one count may stay when Back leads to another one.
      key={countId}
      session={session}
      outletId={outletId}
      countId={countId}
    />
  );
}
