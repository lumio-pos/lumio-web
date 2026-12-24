import { http } from "msw";
import { onTestFinished, vi } from "vitest";
import type {
  LegalEntity,
  Outlet,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { planPrice, subscription } from "./billing.ts";
import { now } from "./now.ts";
import { openPage } from "./open-page.tsx";
import { nusantara, outletsAsListed, senjaBali } from "./outlets.ts";
import { staff } from "./staff.ts";

type Outlets = {
  url?: string;
  /** A test that adds one to this array also adds it to the answers. */
  outlets?: Outlet[];
  legalEntities?: LegalEntity[];
  user?: Partial<Session>;
  /** Whether the person works in every outlet. */
  hasAllOutlets?: boolean;
};

/** Opens the page Outlet as the design draws it, with the changes of the test. */
export function openOutlets({
  url = "/outlets",
  outlets = outletsAsListed,
  legalEntities = [senjaBali, nusantara],
  user,
  hasAllOutlets = true,
}: Outlets = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => void vi.useRealTimers());
  apiServer.use(
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
    http.get("/api/legal-entities", () =>
      ok(legalEntities, { total: legalEntities.length }),
    ),
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
    http.get("/api/billing/plan", () => ok(planPrice)),
    http.get("/api/subscription", () => ok(subscription())),
  );
  return openPage(url, { outletIds: outlets.map(({ id }) => id), ...user });
}
