import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { DiscountsPage } from "../../features/discounts/discounts-page.tsx";
import { choiceParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/discounts")({
  validateSearch: v.object({
    kind: choiceParam("percent", "amount", "buy_get"),
    status: choiceParam("active", "inactive"),
  }),
  component: DiscountsRoute,
});

function DiscountsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <DiscountsPage
        session={session}
        filters={filters}
        onFilterChange={(changes) =>
          void navigate({
            search: (last) => ({ ...last, ...changes }),
            replace: true,
            resetScroll: false,
            // A form that has just been saved is still there when this clears
            // the filters, and would ask whether to lose its input.
            ignoreBlocker: true,
          })
        }
      />
    )
  );
}
