import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { DaysPage } from "../../features/reports/day-close/days-page.tsx";
import { reportParams } from "../../features/reports/report-view.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/day-close/")({
  validateSearch: v.object(reportParams),
  component: DaysRoute,
});

function DaysRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  if (!session) return null;
  if (!session.permissions.includes("day-close-reports.view")) {
    return <NoAccessPage name={item.name} />;
  }
  return (
    <DaysPage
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
