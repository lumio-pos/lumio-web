import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import {
  ShiftNotFoundPage,
  ShiftPage,
} from "../../features/reports/day-close/shift-page.tsx";
import { idParam } from "../../lib/search-params.ts";
import { item } from "../-navigation/reports.ts";

export const Route = createFileRoute("/_signed-in/reports/shifts/$shiftId")({
  component: ShiftRoute,
});

function ShiftRoute() {
  const session = useSession();
  const { shiftId } = Route.useParams();
  const id = v.parse(idParam, shiftId);
  if (!session) return null;
  if (!session.permissions.includes("shifts.view")) {
    return <NoAccessPage name={item.name} />;
  }
  // No shift has such an id, and the API would refuse the request.
  if (id === undefined) return <ShiftNotFoundPage session={session} />;
  // Nothing of one shift may stay when Back leads to another one.
  return <ShiftPage key={id} session={session} shiftId={id} />;
}
