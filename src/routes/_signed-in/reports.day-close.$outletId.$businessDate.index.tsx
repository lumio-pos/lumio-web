import { createFileRoute } from "@tanstack/react-router";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { DayNotFoundPage } from "../../features/reports/day-close/day-frame.tsx";
import { DayPage } from "../../features/reports/day-close/day-page.tsx";
import { toDayAddress } from "../../features/reports/day-close/day-query.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute(
  "/_signed-in/reports/day-close/$outletId/$businessDate/",
)({ component: DayRoute });

function DayRoute() {
  const session = useSession();
  const address = toDayAddress(Route.useParams());
  if (!session) return null;
  if (!session.permissions.includes("day-close-reports.view")) {
    return <NoAccessPage name={item.name} />;
  }
  if (!address) return <DayNotFoundPage />;
  return (
    <DayPage
      // Nothing of one day may stay when Back leads to another one.
      key={`${address.outletId} ${address.businessDate}`}
      session={session}
      address={address}
    />
  );
}
