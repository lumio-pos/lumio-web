import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { HomePage } from "../../features/home/home-page.tsx";

export const Route = createFileRoute("/_signed-in/")({
  validateSearch: v.object({
    // Anything but an id is no choice, and the router takes it off the address.
    outletId: v.fallback(v.optional(v.pipe(v.string(), v.uuid())), undefined),
  }),
  component: HomeRoute,
});

function HomeRoute() {
  const session = useSession();
  const { outletId } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <HomePage
        session={session}
        outletId={outletId}
        onOutletChange={(id) =>
          void navigate({
            search: { outletId: id },
            replace: true,
            resetScroll: false,
          })
        }
      />
    )
  );
}
