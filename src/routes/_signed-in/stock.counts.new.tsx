import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import {
  CountPage,
  newCountMessage,
} from "../../features/stock/count-page.tsx";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/stock/counts/new")({
  validateSearch: v.object({ outletId: idParam }),
  component: NewCountRoute,
});

function NewCountRoute() {
  const session = useSession();
  const { outletId } = Route.useSearch();
  // A refused save reads the session again. Asked at every render, this would
  // take the page away with everything that is typed in it.
  const [mayWrite] = useState(
    () => session?.permissions.includes("stock.manage") ?? false,
  );
  if (!session) return null;
  if (!mayWrite) return <NoAccessPage name={newCountMessage} />;
  // A form for another outlet is another form.
  return <CountPage key={outletId} session={session} outletId={outletId} />;
}
