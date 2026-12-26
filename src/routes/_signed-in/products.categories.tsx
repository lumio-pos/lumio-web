import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { CategoriesPage } from "../../features/products/categories-page.tsx";
import { choiceParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/products/categories")({
  validateSearch: v.object({ status: choiceParam("active", "archived") }),
  component: CategoriesRoute,
});

function CategoriesRoute() {
  const session = useSession();
  const { status } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <CategoriesPage
        session={session}
        status={status}
        onStatusChange={(next) =>
          void navigate({
            search: { status: next },
            replace: true,
            resetScroll: false,
          })
        }
      />
    )
  );
}
