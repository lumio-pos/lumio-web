import { http } from "msw";
import type {
  BillSettings,
  BillSettingsUpdate,
  Outlet,
  OutletBillSettingsUpdate,
  OutletTenderSelection,
  ReceiptSettings,
  ReceiptSettingsUpdate,
  Session,
  Tender,
  TenderCreate,
  TenderUpdate,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { billSettings, outletBillSettings } from "./bill-settings.ts";
import { openPage } from "./open-page.tsx";
import { sudirman } from "./outlets.ts";
import { receiptSettings } from "./receipt-settings.ts";
import { staff } from "./staff.ts";
import { cash, tender, tenders } from "./tenders.ts";

/** By name, as the API sorts them. */
const listOutlets = (outlets: Outlet[]) =>
  ok(
    [...outlets].sort((one, other) => one.name.localeCompare(other.name)),
    { total: outlets.length },
  );

type PaymentsOptions = Partial<Session> & {
  url?: string;
  /** The methods of the business. */
  rows?: Tender[];
  /** The outlets of the person, and what each accepts. */
  accepted?: [Outlet, Tender[]][];
  hasAllOutlets?: boolean;
};

/** Opens the payment methods, with an API that keeps what it is sent. */
export function openPayments({
  url = "/settings/payments",
  rows = tenders,
  accepted = [[sudirman, [cash]]],
  hasAllOutlets = true,
  ...user
}: PaymentsOptions = {}) {
  let saved = rows;
  const lists = new Map(
    accepted.map(([{ id }, list]) => [id, list.map((each) => each.id)]),
  );
  const created: TenderCreate[] = [];
  const updated: TenderUpdate[] = [];
  const replaced: string[][] = [];

  const readList = (outletId: string) => {
    const list = (lists.get(outletId) ?? []).flatMap(
      (id) => saved.find((each) => each.id === id && each.isActive) ?? [],
    );
    return ok(list, { total: list.length });
  };
  const change = (tenderId: string, changes: TenderUpdate) => {
    saved = saved.map((each) =>
      each.id === tenderId ? ({ ...each, ...changes } as Tender) : each,
    );
    if (changes.isActive !== false) return;
    for (const [outletId, ids] of lists) {
      lists.set(
        outletId,
        ids.filter((id) => id !== tenderId),
      );
    }
  };

  apiServer.use(
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
    http.get("/api/outlets", () =>
      listOutlets(accepted.map(([outlet]) => outlet)),
    ),
    http.get("/api/tenders", () => ok(saved, { total: saved.length })),
    http.post<never, TenderCreate>("/api/tenders", async ({ request }) => {
      const { id, kind, name } = await request.json();
      created.push({ id, kind, name });
      const added = tender(id, { kind, name, sortOrder: saved.length });
      saved = [...saved, added];
      return ok(added);
    }),
    http.patch<{ tenderId: string }, TenderUpdate>(
      "/api/tenders/:tenderId",
      async ({ params, request }) => {
        const changes = await request.json();
        updated.push(changes);
        change(params.tenderId, changes);
        return ok(saved.find(({ id }) => id === params.tenderId) ?? null);
      },
    ),
    http.get<{ outletId: string }>(
      "/api/outlets/:outletId/tenders",
      ({ params }) => readList(params.outletId),
    ),
    http.put<{ outletId: string }, OutletTenderSelection>(
      "/api/outlets/:outletId/tenders",
      async ({ params, request }) => {
        const { tenderIds } = await request.json();
        replaced.push(tenderIds);
        const isOn = (id: string) =>
          saved.some((each) => each.id === id && each.isActive);
        if (!tenderIds.includes(cash.id) || !tenderIds.every(isOn)) {
          return fail(400, "E-140005", { field: "tenderIds" });
        }
        lists.set(params.outletId, tenderIds);
        return readList(params.outletId);
      },
    ),
  );
  const page = openPage(url, {
    outletIds: accepted.map(([{ id }]) => id),
    ...user,
  });
  return {
    ...page,
    created,
    updated,
    replaced,
    /** What somebody else does while the page is open. */
    meanwhile: {
      turnOff: ({ id }: Tender) => change(id, { isActive: false }),
      accept: (outlet: Outlet, { id }: Tender) => {
        lists.set(outlet.id, [...(lists.get(outlet.id) ?? []), id]);
      },
    },
  };
}

type TaxOptions = Partial<Session> & {
  /** The settings of the business. */
  business?: Partial<BillSettings>;
  /** The outlets of the person, and the rate that each has of its own. */
  rates?: [Outlet, string | null][];
  hasAllOutlets?: boolean;
};

/** Opens the tax, with an API that keeps what it is sent. */
export function openTax({
  business,
  rates = [[sudirman, null]],
  hasAllOutlets = true,
  ...user
}: TaxOptions = {}) {
  let saved = billSettings(business);
  const ownRates = new Map(rates.map(([{ id }, rate]) => [id, rate]));
  const sent: BillSettingsUpdate[] = [];
  const sentRates: [outletId: string, OutletBillSettingsUpdate][] = [];
  apiServer.use(
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
    http.get("/api/bill-settings", () => ok(saved)),
    http.patch<never, BillSettingsUpdate>(
      "/api/bill-settings",
      async ({ request }) => {
        const changes = await request.json();
        sent.push(changes);
        saved = { ...saved, ...changes } as BillSettings;
        return ok(saved);
      },
    ),
    http.get("/api/outlets", () =>
      listOutlets(rates.map(([outlet]) => outlet)),
    ),
    http.get<{ outletId: string }>(
      "/api/outlets/:outletId/bill-settings",
      ({ params: { outletId } }) =>
        ok(outletBillSettings(outletId, ownRates.get(outletId) ?? null)),
    ),
    http.patch<{ outletId: string }, OutletBillSettingsUpdate>(
      "/api/outlets/:outletId/bill-settings",
      async ({ params: { outletId }, request }) => {
        const changes = await request.json();
        sentRates.push([outletId, changes]);
        ownRates.set(outletId, changes.pbjtRate);
        return ok(outletBillSettings(outletId, changes.pbjtRate));
      },
    ),
  );
  const page = openPage("/settings/tax", {
    outletIds: rates.map(([{ id }]) => id),
    ...user,
  });
  return {
    ...page,
    sent,
    sentRates,
    /** What somebody else does while the page is open. */
    meanwhile: (changes: Partial<BillSettings>) => {
      saved = { ...saved, ...changes };
    },
  };
}

type ReceiptOptions = Partial<Session> & {
  url?: string;
  /** The outlets of the person, and what each has other than the design. */
  settings?: [Outlet, Partial<ReceiptSettings>][];
};

/** Opens the receipt, with an API that keeps what it is sent. */
export function openReceipt({
  url = "/settings/receipt",
  settings = [[sudirman, {}]],
  ...user
}: ReceiptOptions = {}) {
  const saved = new Map(
    settings.map(([{ id }, changes]) => [id, receiptSettings(id, changes)]),
  );
  const change = (outletId: string, changes: Partial<ReceiptSettings>) => {
    const next = { ...receiptSettings(outletId), ...saved.get(outletId) };
    saved.set(outletId, { ...next, ...changes });
  };
  const sent: [outletId: string, ReceiptSettingsUpdate][] = [];
  apiServer.use(
    http.get("/api/outlets", () =>
      listOutlets(settings.map(([outlet]) => outlet)),
    ),
    http.get<{ outletId: string }>(
      "/api/outlets/:outletId/receipt-settings",
      ({ params: { outletId } }) => ok(saved.get(outletId) ?? null),
    ),
    http.put<{ outletId: string }, ReceiptSettingsUpdate>(
      "/api/outlets/:outletId/receipt-settings",
      async ({ params: { outletId }, request }) => {
        const body = await request.json();
        sent.push([outletId, body]);
        change(outletId, body);
        return ok(saved.get(outletId) ?? null);
      },
    ),
  );
  const page = openPage(url, {
    outletIds: settings.map(([{ id }]) => id),
    ...user,
  });
  return {
    ...page,
    sent,
    /** What somebody else does while the page is open. */
    meanwhile: ({ id }: Outlet, changes: Partial<ReceiptSettings>) =>
      change(id, changes),
  };
}
