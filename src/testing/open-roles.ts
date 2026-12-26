import { http } from "msw";
import type {
  Role,
  Session,
  Staff,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { kemang } from "./outlets.ts";
import { without } from "./permissions.ts";
import { budi, holders, managerRole, rina, roles } from "./roles.ts";

/** What the pages of the roles read: the roles and who holds them. */
export function answerRoles(rows: Role[] = roles, staff: Staff[] = holders) {
  apiServer.use(
    http.get("/api/roles", () => ok(rows, { total: rows.length })),
    http.get("/api/roles/:roleId", ({ params }) => {
      const found = rows.find(({ id }) => id === params.roleId);
      return found ? ok(found) : fail(404, "E-130003");
    }),
    http.get("/api/staff", () => ok(staff, { total: staff.length })),
    http.get("/api/staff/:staffId", ({ params }) => {
      const found = staff.find(({ id }) => id === params.staffId);
      return found ? ok(found) : fail(404, "E-160001");
    }),
  );
}

export const asOwner = { staffId: rina.id };
/** Works in every outlet and may change no role. */
export const asReader = {
  staffId: rina.id,
  permissions: without("roles.manage"),
};
export const asManager = {
  staffId: budi.id,
  permissions: managerRole.permissions,
  outletIds: [kemang.id],
  hasAllOutlets: false,
};
export const withoutPaying: Partial<Session> = {
  subscriptionStatus: {
    state: "read_only",
    sellingAllowed: false,
    stateEndsAt: null,
    changedAt: "2026-12-19T09:00:00.000Z",
    suspendedAt: null,
  },
};

/** Opens the page of a role by its address. */
export function openRole(
  { id }: Role,
  user: Partial<Session> = asReader,
  staff: Staff[] = holders,
) {
  answerRoles(roles, staff);
  return openPage(`/roles/${id}`, user);
}
