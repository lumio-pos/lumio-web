import type {
  ErrorBody,
  Outlet,
  OutletListBody,
  SalesSummaryReport,
  SalesTotals,
  Session,
  Shift,
  Staff,
  Tenant,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../src/lib/api/request.ts";

export type Answer<Body> = {
  /** Null when no answer comes. */
  status: number | null;
  /** A text is a page that does not come from the API. */
  body: Body | string;
  released?: Promise<void>;
};

export const noConnection: Answer<never> = { status: null, body: "" };

export const proxyPage: Answer<never> = {
  status: 502,
  body: "<!doctype html><title>502 Bad Gateway</title><h1>502 Bad Gateway</h1>",
};

export function ok<
  Result extends
    Session | Tenant | Staff | Outlet[] | SalesSummaryReport | Shift[] | null,
>(result: Result, meta: OutletListBody["meta"] = {}) {
  return {
    status: 200,
    body: {
      success: true as const,
      message: "OK.",
      meta,
      errors: [],
      result,
    },
  };
}

export function fail(
  status: number,
  code: ErrorCode,
  {
    field = "_root",
    retryAfterSeconds,
  }: { field?: string; retryAfterSeconds?: number } = {},
): Answer<ErrorBody> {
  return {
    status,
    body: {
      success: false,
      message: "The request failed.",
      meta: { retryAfterSeconds },
      errors: [{ code, field, message: "The request failed." }],
      result: null,
    },
  };
}

/** The answer waits until the test calls `release()`. */
export function held<Body>(answer: Answer<Body>) {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ...answer, released, release };
}

const id = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c9d";
const createdAt = "2026-12-23T09:00:00.000Z";

export function session(changes: Partial<Session> = {}): Session {
  return {
    accountId: id,
    tenantId: id,
    staffId: id,
    email: "siti@warungsiti.example",
    csrfToken: "a".repeat(64),
    idleExpiresAt: "2026-12-23T09:30:00.000Z",
    expiresAt: "2026-12-23T21:00:00.000Z",
    role: { id, name: "Owner" },
    permissions: ["reports.view", "outlets.view", "staff.view"],
    outletIds: [id],
    subscriptionStatus: {
      state: "trial",
      sellingAllowed: true,
      stateEndsAt: null,
      changedAt: "2026-12-23T09:00:00.000Z",
    },
    ...changes,
  };
}

export function tenant(changes: Partial<Tenant> = {}): Tenant {
  return {
    id,
    name: "Kopi Senja",
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export function staff(changes: Partial<Staff> = {}): Staff {
  return {
    id,
    name: "Rina Wijaya",
    roleId: id,
    hasAllOutlets: true,
    outletIds: [],
    isActive: true,
    hasBackOfficeAccess: true,
    isPinSet: false,
    lockState: "none",
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export function outlet(changes: Partial<Outlet> = {}): Outlet {
  return {
    id,
    name: "Kopi Senja · Kemang",
    address: null,
    phone: null,
    legalEntityId: null,
    timeZone: "Asia/Jakarta",
    businessDayCutoff: "00:00",
    businessDayEffectiveFrom: null,
    isActive: true,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export const noSales: SalesTotals = {
  salesCount: 0,
  itemsAmount: 0,
  discountAmount: 0,
  taxAmount: 0,
  totalAmount: 0,
  salesExcludingTaxAmount: 0,
  refundAmount: 0,
  refundTaxAmount: 0,
};

export function salesSummary(
  changes: Partial<SalesSummaryReport> = {},
): SalesSummaryReport {
  return {
    businessDateFrom: "2026-12-11",
    businessDateTo: "2026-12-22",
    rows: [],
    grandTotals: noSales,
    dataAsOf: "2026-12-20T14:32:00+07:00",
    ...changes,
  };
}

export function openShift(changes: Partial<Shift> = {}): Shift {
  return {
    id,
    outletId: id,
    deviceId: id,
    deviceName: "Kasir A",
    status: "open",
    businessDate: "2026-12-20",
    openedAt: "2026-12-20T08:00:00+07:00",
    openReceivedAt: "2026-12-20T08:00:01+07:00",
    openedBy: { id, name: "Budi Santoso" },
    openingFloat: 500_000,
    expectedCash: 500_000,
    closedAt: null,
    closeReceivedAt: null,
    closedBy: null,
    closeSource: null,
    countedCash: null,
    cashDifference: null,
    flags: [],
    ...changes,
  };
}
