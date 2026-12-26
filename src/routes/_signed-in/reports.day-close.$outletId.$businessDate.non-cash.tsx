import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { DayNotFoundPage } from "../../features/reports/day-close/day-frame.tsx";
import { toDayAddress } from "../../features/reports/day-close/day-query.ts";
import { NonCashPage } from "../../features/reports/day-close/non-cash-page.tsx";
import { idParam, pageParam, textParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute(
  "/_signed-in/reports/day-close/$outletId/$businessDate/non-cash",
)({
  validateSearch: v.object({
    search: textParam,
    tenderId: idParam,
    noReference: v.fallback(v.optional(v.literal(true)), undefined),
    page: pageParam,
  }),
  component: NonCashRoute,
});

function NonCashRoute() {
  const session = useSession();
  const params = Route.useParams();
  const address = toDayAddress(params);
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("day-close-reports.view")) {
    return <NoAccessPage name={item.name} />;
  }
  if (!address) {
    return <DayNotFoundPage outletId={v.parse(idParam, params.outletId)} />;
  }
  return (
    <NonCashPage
      // Nothing of one day may stay when Back leads to another one.
      key={`${address.outletId} ${address.businessDate}`}
      session={session}
      address={address}
      filters={filters}
      onFilterChange={(changes) =>
        void navigate({
          // A new filter starts at the first page.
          search: (last) => ({ ...last, page: undefined, ...changes }),
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
