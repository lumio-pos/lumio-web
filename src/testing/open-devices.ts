import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  Device,
  DevicePrinter,
  Outlet,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { tills } from "./devices.ts";
import { now } from "./now.ts";
import { openPage } from "./open-page.tsx";
import { kemang, sudirman } from "./outlets.ts";
import { mainPrinter, receiptSettings, sparePrinter } from "./printers.ts";
import { session } from "./session.ts";

/** The session of a business that stopped paying. */
export const readOnly: Partial<Session> = {
  subscriptionStatus: {
    ...session().subscriptionStatus,
    state: "read_only",
    sellingAllowed: false,
  },
};

type Devices = {
  url?: string;
  /** Those of the outlets of the person, by name. */
  devices?: Device[];
  outlets?: Outlet[];
  /** Those of every device, the oldest first. */
  printers?: DevicePrinter[];
  user?: Partial<Session>;
};

/** Opens the page Perangkat as the design draws it, with the changes of the test. */
export function openDevices({
  url = "/devices",
  devices = tills,
  outlets = [kemang, sudirman],
  printers = [mainPrinter, sparePrinter],
  user,
}: Devices = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now });
  vi.stubEnv("TZ", "Asia/Jakarta");
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  apiServer.use(
    http.get("/api/devices", ({ request }) => {
      const params = new URL(request.url).searchParams;
      const outletId = params.get("outletId");
      const state = params.get("state");
      const found = devices.filter(
        (device) =>
          (outletId === null || device.outletId === outletId) &&
          (state === null || device.state === state),
      );
      const pageSize = Number(params.get("pageSize"));
      const start = (Number(params.get("page")) - 1) * pageSize;
      return ok(found.slice(start, start + pageSize), { total: found.length });
    }),
    http.get("/api/devices/:id", ({ params: { id } }) => {
      const found = devices.find((device) => device.id === id);
      return found ? ok(found) : fail(404, "E-170001");
    }),
    http.get("/api/devices/:id/printers", () =>
      ok(printers, { total: printers.length }),
    ),
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/outlets/:id/receipt-settings", () => ok(receiptSettings)),
    http.get("/api/audit-events", () => ok([], { hasMore: false })),
  );
  return openPage(url, { outletIds: outlets.map(({ id }) => id), ...user });
}
