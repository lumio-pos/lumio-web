import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { RoleNotFoundPage, RolePage } from "../../features/roles/role-page.tsx";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/roles/$roleId")({
  component: RoleRoute,
});

function RoleRoute() {
  const session = useSession();
  const { roleId } = Route.useParams();
  const id = v.parse(idParam, roleId);
  if (!session) return null;
  // No role has such an id, and the API would refuse the request.
  if (id === undefined) return <RoleNotFoundPage />;
  // Nothing of one role may stay when Back leads to another one.
  return <RolePage key={id} session={session} roleId={id} />;
}
