import { http } from "msw";
import type {
  Outlet,
  Session,
  Staff,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { kemang, sudirman } from "./outlets.ts";
import { everybody } from "./people.ts";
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
  user?: Partial<Session>;
};

/** Opens the page with the business that the design draws. */
export function openStaff({
  url = "/staff",
  people = everybody,
  outlets = [kemang, sudirman],
  user,
}: StaffPage = {}) {
  apiServer.use(
    http.get("/api/staff", ({ request }) => {
      const params = new URL(request.url).searchParams;
      const outletId = params.get("outletId");
      const isActive = params.get("isActive");
      const found = people.filter(
        (person) =>
          (isActive === null || String(person.isActive) === isActive) &&
          (outletId === null ||
            person.hasAllOutlets ||
            person.outletIds.includes(outletId)),
      );
      const pageSize = Number(params.get("pageSize"));
      const start = (Number(params.get("page")) - 1) * pageSize;
      return ok(found.slice(start, start + pageSize), { total: found.length });
    }),
    http.get("/api/staff/:staffId", ({ params }) => {
      const person = people.find(({ id }) => id === params.staffId);
      return person ? ok(person) : fail(404, "E-160001");
    }),
    http.get("/api/roles", () => ok(roles, { total: roles.length })),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
  );
  return openPage(url, {
    role: ownerRole,
    outletIds: outlets.map(({ id }) => id),
    ...user,
  });
}
