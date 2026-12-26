import { http } from "msw";
import type {
  Item,
  Refund,
  RefundCreate,
  Sale,
  Shift,
  Tender,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { openTransactions } from "./open-transactions.ts";
import {
  outletTenders,
  refund as sampleRefund,
  sale as sampleSale,
  saleShift,
} from "./transactions.ts";

type Receipt = {
  sale?: Sale;
  /** The refunds that the receipt names. */
  refunds?: Refund[];
  /** That the outlet accepts. */
  tenders?: Tender[];
  /** The open ones of the outlet. */
  shifts?: Shift[];
  /** The items that the services of the receipt are sold as. */
  catalogue?: Item[];
};

/**
 * Opens a receipt, unless `url` names another page. The API behind it keeps the
 * receipt and pays back as the contract says. `pay` is its answer to a refund,
 * for a test that wants it to get lost on the way.
 */
export function openReceipt({
  sale: soldAs = sampleSale(),
  refunds = [],
  tenders = outletTenders,
  shifts = [saleShift],
  catalogue = [],
  url = `/reports/transactions/${soldAs.id}`,
  ...answers
}: Receipt & { url?: string } & Parameters<typeof openTransactions>[1] = {}) {
  let sale = soldAs;
  const stored = new Map(refunds.map((refund) => [refund.id, refund]));
  /** The body of each request for a refund. */
  const sent: RefundCreate[] = [];
  /** What the drawer can choose from. A test can change it at any time. */
  const offered = { tenders, shifts };

  async function pay(request: Request) {
    const body = (await request.json()) as RefundCreate;
    sent.push(body);
    const known = stored.get(body.id);
    if (known) {
      const isSame =
        JSON.stringify(valuesOf(known)) ===
        JSON.stringify(valuesOf({ ...body, saleId: sale.id }));
      return isSame ? ok(known) : fail(409, "E-100009");
    }
    const paidWith = offered.tenders.find(({ id }) => id === body.tenderId);
    if (!paidWith) return fail(400, "E-400005");
    if (paidWith.kind === "cash" && !body.shiftId) return fail(400, "E-400006");
    if (body.shiftId && !offered.shifts.some(({ id }) => id === body.shiftId)) {
      return fail(409, "E-400007");
    }
    if (body.reason === "other" && !body.note) return fail(400, "E-400008");
    const lines = body.lines.map(({ saleLineId, quantity, stockAction }) => {
      const line = sale.lines.find(({ id }) => id === saleLineId);
      if (!line) throw new Error(`The receipt has no line ${saleLineId}.`);
      const units = line.refundedQuantity + quantity;
      const amount =
        Math.round((line.totalAmount * units) / line.quantity) -
        line.refundedAmount;
      return { line, units, quantity, stockAction, amount };
    });
    const tooMany = lines.findIndex(({ line, units }) => units > line.quantity);
    if (tooMany >= 0) {
      return fail(409, "E-400004", { field: `lines.${tooMany}.quantity` });
    }

    const refund = sampleRefund(
      lines.map(({ line, quantity, stockAction, amount }) => ({
        saleLineId: line.id,
        itemName: line.itemName,
        quantity,
        stockAction,
        amount,
        costAmount: null,
      })),
      {
        id: body.id,
        createdAt: new Date().toISOString(),
        shiftId: body.shiftId ?? null,
        tenderId: paidWith.id,
        tenderName: paidWith.name,
        kind: paidWith.kind,
        referenceNumber: body.referenceNumber ?? null,
        reason: body.reason,
        note: body.note ?? null,
      },
    );
    stored.set(refund.id, refund);
    const all = sale.lines.map((line) => {
      const paid = lines.find(({ line: { id } }) => id === line.id);
      return paid
        ? {
            ...line,
            refundedQuantity: paid.units,
            refundedAmount: line.refundedAmount + paid.amount,
          }
        : line;
    });
    const isAll = all.every((line) => line.refundedQuantity === line.quantity);
    sale = {
      ...sale,
      lines: all,
      status: isAll ? "refunded" : "partially_refunded",
      refunds: [...sale.refunds, refund],
    };
    return ok(refund);
  }

  apiServer.use(
    http.get("/api/sales/:saleId", ({ params }) =>
      params.saleId === sale.id ? ok(sale) : fail(404, "E-400001"),
    ),
    http.get("/api/refunds/:refundId", ({ params }) => {
      const refund = stored.get(String(params.refundId));
      return refund ? ok(refund) : fail(404, "E-400002");
    }),
    http.get(`/api/outlets/${sale.outletId}/tenders`, () =>
      ok(offered.tenders, { total: offered.tenders.length }),
    ),
    http.get("/api/items/:itemId", ({ params }) => {
      const item = catalogue.find(({ id }) => id === params.itemId);
      return item ? ok(item) : fail(404, "E-210009");
    }),
    http.get("/api/shifts", () => ok(offered.shifts, { hasMore: false })),
    http.post("/api/sales/:saleId/refunds", ({ request }) => pay(request)),
  );
  return { ...openTransactions(url, answers), pay, sent, stored, offered };
}

/** What a repeat of a refund has to have in common with it. */
function valuesOf({
  saleId,
  lines,
  reason,
  tenderId,
  shiftId = null,
  referenceNumber = null,
  note = null,
}: RefundCreate & { saleId: string }) {
  return [
    saleId,
    lines.map(({ saleLineId, quantity, stockAction }) => [
      saleLineId,
      quantity,
      stockAction,
    ]),
    reason,
    tenderId,
    shiftId,
    referenceNumber,
    note,
  ];
}
