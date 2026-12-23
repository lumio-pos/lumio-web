import type {
  Device,
  ErrorBody,
  ItemSalesRow,
  Outlet,
  OutletListBody,
  SalesSummaryReport,
  Session,
  Shift,
  Staff,
  StockAlert,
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
    | Session
    | Tenant
    | Staff
    | Outlet[]
    | SalesSummaryReport
    | Shift[]
    | ItemSalesRow[]
    | StockAlert[]
    | Device[]
    | null,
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
