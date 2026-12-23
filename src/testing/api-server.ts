import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";
import type {
  DeviceListBody,
  EmptySuccessBody,
  ErrorBody,
  ItemSalesListBody,
  OutletListBody,
  SalesSummaryReportBody,
  SessionBody,
  ShiftListBody,
  StaffBody,
  StockAlertListBody,
  TenantBody,
} from "../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../lib/api/request.ts";
import { salesSummary } from "./sales.ts";
import { tenant } from "./tenant.ts";

type SuccessBody =
  | SessionBody
  | TenantBody
  | StaffBody
  | OutletListBody
  | SalesSummaryReportBody
  | ShiftListBody
  | ItemSalesListBody
  | StockAlertListBody
  | DeviceListBody
  | EmptySuccessBody;

/**
 * Importing this file starts the server for the tests of the importing file.
 * It answers what a page behind sign-in asks for by itself. The sidebar asks
 * for both names. By default the person has none, so that it shows the email of
 * the session. The home page, which opens after a sign-in, finds no outlet and
 * nothing in the other lists.
 */
export const apiServer = setupServer(
  http.get("/api/tenant", () => ok(tenant())),
  http.get("/api/staff/:staffId", () => fail(403, "E-110011")),
  http.get("/api/outlets", () => ok([], { total: 0 })),
  http.get("/api/reports/sales-summary", () => ok(salesSummary())),
  http.get("/api/shifts", () => ok([], { hasMore: false })),
  http.get("/api/devices", () => ok([], { total: 0 })),
  http.get("/api/stock-alerts", () => ok([], { total: 0 })),
  http.get("/api/reports/item-sales", () => ok([], { total: 0 })),
);

beforeAll(() => apiServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => apiServer.resetHandlers());
afterAll(() => apiServer.close());

export function ok(
  result: SuccessBody["result"],
  meta: SuccessBody["meta"] = {},
) {
  const body = {
    success: true,
    message: "OK.",
    meta,
    errors: [],
    result,
  } satisfies SuccessBody;
  return HttpResponse.json(body);
}

export function fail(
  status: number,
  code: ErrorCode,
  {
    field = "_root",
    retryAfterSeconds,
  }: { field?: string; retryAfterSeconds?: number } = {},
) {
  const body: ErrorBody = {
    success: false,
    message: "The request failed.",
    meta: { retryAfterSeconds },
    errors: [{ code, field, message: "The request failed." }],
    result: null,
  };
  return HttpResponse.json(body, { status });
}
