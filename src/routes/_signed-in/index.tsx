import { createFileRoute, redirect } from "@tanstack/react-router";
import * as v from "valibot";
import { sessionQuery, useSession } from "../../features/auth/session.ts";
import { HomePage } from "../../features/home/home-page.tsx";
import { idParam } from "../../lib/search-params.ts";
import { canOpen, navigation } from "../-navigation.ts";

export const Route = createFileRoute("/_signed-in/")({
  validateSearch: v.object({ outletId: idParam }),
  // A sign-in leads here, also for a role without Beranda. Not in the shell,
  // where a person whose role changes would leave Beranda without a word.
  beforeLoad: ({ context }) => {
    const session = context.queryClient.getQueryData(sessionQuery.queryKey);
    const firstPage =
      session && navigation.find((item) => canOpen(item, session));
    if (firstPage && firstPage.to !== "/") {
      redirect({ to: firstPage.to, throw: true });
    }
  },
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
