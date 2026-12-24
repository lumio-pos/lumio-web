import { http } from "msw";
import type {
  Invitation,
  Outlet,
  Session,
  Staff,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { kemang, sudirman } from "./outlets.ts";
import { budisInvitation, everybody, listed } from "./people.ts";
import { ownerRole, roles } from "./roles.ts";
import { session } from "./session.ts";

/** The session of a business that stopped paying. */
export const readOnly: Partial<Session> = {
  subscriptionStatus: {
    ...session().subscriptionStatus,
    state: "read_only",
    sellingAllowed: false,
  },
};

type StaffPage = {
  url?: string;
  /** Those whom the person of the test may see, by name. */
  people?: Staff[];
  outlets?: Outlet[];
  /** The open ones. */
  invitations?: Invitation[];
  user?: Partial<Session>;
};

/** Opens the page with the business that the design draws. */
export function openStaff({
  url = "/staff",
  people = everybody,
  outlets = [kemang, sudirman],
  invitations = [budisInvitation],
  user,
}: StaffPage = {}) {
  apiServer.use(
    http.get("/api/staff", ({ request }) => {
      const { rows, total } = listed(people, new URL(request.url).searchParams);
      return ok(rows, { total });
    }),
    http.get("/api/staff/:staffId", ({ params }) => {
      const person = people.find(({ id }) => id === params.staffId);
      return person ? ok(person) : fail(404, "E-160001");
    }),
    http.get("/api/roles", () => ok(roles, { total: roles.length })),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/invitations", () =>
      ok(invitations, { total: invitations.length }),
    ),
  );
  return openPage(url, {
    role: ownerRole,
    outletIds: outlets.map(({ id }) => id),
    ...user,
  });
}
