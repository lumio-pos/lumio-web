import { http } from "msw";
import type {
  AuditEvent,
  Item,
  Outlet,
  Session,
  Staff,
} from "../lib/api/generated/model/index.valibot.ts";
import { auditEvents, listEvents } from "./activity.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { tills } from "./devices.ts";
import { openPage } from "./open-page.tsx";
import { kemang, sudirman } from "./outlets.ts";
import { everybody, listed, rina } from "./people.ts";
import { listProducts, milkCoffee } from "./products.ts";
import { roles } from "./roles.ts";
import { beans, milk } from "./stock.ts";
import { tenders } from "./tenders.ts";

type Log = Partial<Session> & {
  /** The newest first. */
  events?: AuditEvent[];
  outlets?: Outlet[];
  people?: Staff[];
  items?: Item[];
  /** Whether the person works in all outlets, and so sees all of the staff. */
  hasAllOutlets?: boolean;
};

/** Opens the log that the design draws, with the changes of the test. */
export function openActivity(
  search = "",
  {
    events = auditEvents,
    outlets = [kemang, sudirman],
    people = everybody,
    items = [milkCoffee, milk, beans],
    hasAllOutlets = true,
    ...user
  }: Log = {},
) {
  apiServer.use(
    http.get("/api/audit-events", ({ request }) => {
      const { searchParams } = new URL(request.url);
      const { result, meta } = listEvents(events, searchParams);
      return ok(result, meta);
    }),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/staff", ({ request }) => {
      const { rows, total } = listed(people, new URL(request.url).searchParams);
      return ok(rows, { total });
    }),
    http.get("/api/staff/:staffId", () => ok({ ...rina, hasAllOutlets })),
    http.get("/api/devices", () => ok(tills, { total: tills.length })),
    http.get("/api/tenders", () => ok(tenders, { total: tenders.length })),
    http.get("/api/items", ({ request }) => {
      const { result, meta } = listProducts(items, new URL(request.url));
      return ok(result, meta);
    }),
    http.get("/api/items/:itemId", ({ params }) => {
      const item = items.find(({ id }) => id === params.itemId);
      return item ? ok(item) : fail(404, "E-210009");
    }),
    http.get("/api/roles/:roleId", ({ params }) => {
      const role = roles.find(({ id }) => id === params.roleId);
      return role ? ok(role) : fail(404, "E-130003");
    }),
  );
  return openPage(`/settings/activity${search}`, {
    outletIds: outlets.map(({ id }) => id),
    ...user,
  });
}
