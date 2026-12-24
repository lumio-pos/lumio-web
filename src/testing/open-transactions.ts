import { http } from "msw";
import type {
  Device,
  SaleSummary,
  Staff,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { device } from "./devices.ts";
import { openReport } from "./open-report.ts";
import { bintaro } from "./outlets.ts";
import {
  cashier,
  otherCashier,
  otherTill,
  saturdaySales,
  till,
} from "./transactions.ts";

type Answers = NonNullable<Parameters<typeof openReport>[1]> & {
  transactions?: SaleSummary[];
  people?: Staff[];
  tills?: Device[];
};

/**
 * Opens the list of transactions or a receipt, with the sales that the design
 * draws and the changes of the test. The API filters them as the page asks.
 */
export function openTransactions(
  url: string,
  {
    transactions = saturdaySales,
    people = [cashier, otherCashier],
    tills = [device(bintaro, otherTill), device(bintaro, till)],
    ...answers
  }: Answers = {},
) {
  apiServer.use(
    http.get("/api/sales", ({ request }) => listSales(transactions, request)),
    http.get("/api/staff", () => ok(people, { total: people.length })),
    http.get("/api/devices", () => ok(tills, { total: tills.length })),
  );
  return openReport(url, answers);
}

function listSales(sales: SaleSummary[], { url }: Request) {
  const { searchParams } = new URL(url);
  const get = (name: string) => searchParams.get(name);
  const from = get("businessDateFrom");
  const to = get("businessDateTo");
  const number = get("receiptNumber") ?? get("orderNumber");
  if (number !== null && !get("outletId") && !(from && to)) {
    return fail(400, "E-100008");
  }
  const isAsked = (name: string, ...values: string[]) => {
    const asked = get(name);
    return asked === null || values.includes(asked);
  };
  const found = sales.filter(
    (sale) =>
      (from === null || from <= sale.businessDate) &&
      (to === null || sale.businessDate <= to) &&
      isAsked("outletId", sale.outletId) &&
      isAsked("shiftId", sale.shiftId) &&
      isAsked("status", sale.status) &&
      isAsked("tenderKind", ...sale.tenders.map(({ kind }) => kind)) &&
      isAsked("receiptNumber", sale.receiptNumber) &&
      isAsked("orderNumber", sale.orderNumber),
  );
  const start = Number(get("cursor") ?? 0);
  const end = start + Number(get("limit"));
  const hasMore = found.length > end;
  return ok(found.slice(start, end), {
    hasMore,
    ...(hasMore && { nextCursor: String(end) }),
  });
}
