import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { reportParams } from "../../features/reports/report-view.ts";
import { differences } from "../../features/reports/shifts/differences.ts";
import { ShiftsPage } from "../../features/reports/shifts/shifts-page.tsx";
import { choiceParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/shifts/")({
  validateSearch: v.object({
    ...reportParams,
    difference: choiceParam(...differences),
  }),
  component: ShiftsRoute,
});

function ShiftsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("shifts.view")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <ShiftsPage
      session={session}
      filters={filters}
      onFilterChange={(changes) =>
        void navigate({
          search: (last) => ({ ...last, ...changes }),
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
