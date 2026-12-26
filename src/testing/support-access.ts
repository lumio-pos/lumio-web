import type {
  SupportAccessEvent,
  SupportAccessRequest,
} from "../lib/api/generated/model/index.valibot.ts";
import { toPage } from "./products.ts";

const idOf = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7ba${end}`;

// The design is drawn on 24 December 2026 at 17.42 in Jakarta.
export const supportNow = "2026-12-24T10:42:00.000Z";

/** A request that waits, unless the changes say otherwise. */
export function supportRequest(
  changes: Partial<SupportAccessRequest> = {},
): SupportAccessRequest {
  return {
    id: idOf("001"),
    staffName: "Intan Permata",
    reason: "Kasir A di Kemang gagal mengirim 3 penjualan",
    state: "waiting",
    requestedAt: "2026-12-24T07:40:00.000Z",
    answerBy: "2026-12-31T07:40:00.000Z",
    answeredAt: null,
    answeredByName: null,
    expiresAt: null,
    endedAt: null,
    endedByName: null,
    ...changes,
  };
}

export const waiting = supportRequest();
/** The same after its answer, with 21 hours and 14 minutes left. */
export const running = supportRequest({
  state: "running",
  answeredAt: "2026-12-24T07:56:00.000Z",
  answeredByName: "Rina Wijaya",
  expiresAt: "2026-12-25T07:56:00.000Z",
});
export const endedByShop: SupportAccessRequest = {
  ...running,
  state: "ended",
  endedAt: "2026-12-24T11:02:00.000Z",
  endedByName: "Rina Wijaya",
};
export const otherRunning = supportRequest({
  ...running,
  id: idOf("002"),
  staffName: "Bagas Pratama",
  reason: "Total laporan Bintaro tidak cocok",
});

/** The history that the design draws, the newest first. */
export const pastRequests = [
  supportRequest({
    id: idOf("003"),
    state: "ended",
    endedAt: "2026-12-24T09:00:00.000Z",
  }),
  supportRequest({
    id: idOf("004"),
    staffName: "Bagas Pratama",
    reason: "Total laporan Bintaro tidak cocok",
    state: "ended",
    requestedAt: "2026-12-20T02:00:00.000Z",
    answerBy: "2026-12-27T02:00:00.000Z",
    answeredAt: "2026-12-20T02:05:00.000Z",
    answeredByName: "Rina Wijaya",
    expiresAt: "2026-12-21T02:05:00.000Z",
    endedAt: "2026-12-21T02:05:00.000Z",
  }),
  supportRequest({
    id: idOf("005"),
    staffName: "Bagas Pratama",
    reason: "Refund tidak muncul di laporan",
    state: "refused",
    requestedAt: "2026-12-12T09:20:00.000Z",
    answerBy: "2026-12-19T09:20:00.000Z",
    answeredAt: "2026-12-12T09:31:00.000Z",
    answeredByName: "Rina Wijaya",
  }),
  supportRequest({
    id: idOf("006"),
    staffName: "Dimas Aryanto",
    reason: "Stok tidak turun setelah jualan",
    state: "ended",
    requestedAt: "2026-12-08T05:50:00.000Z",
    answerBy: "2026-12-15T05:50:00.000Z",
    answeredAt: "2026-12-08T06:02:00.000Z",
    answeredByName: "Rina Wijaya",
    expiresAt: "2026-12-09T06:02:00.000Z",
    endedAt: "2026-12-08T06:47:00.000Z",
  }),
  supportRequest({
    id: idOf("007"),
    reason: "Cetak struk gagal di Bintaro",
    state: "ended",
    requestedAt: "2026-12-02T03:00:00.000Z",
    answerBy: "2026-12-09T03:00:00.000Z",
    answeredAt: "2026-12-02T03:15:00.000Z",
    answeredByName: "Rina Wijaya",
    expiresAt: "2026-12-03T03:15:00.000Z",
    endedAt: "2026-12-02T04:40:00.000Z",
    endedByName: "Rina Wijaya",
  }),
];

/** An entry of the history of `endedByShop`. The number makes its id. */
export function supportEvent(
  number: number,
  action: string,
  changes: Partial<SupportAccessEvent> = {},
): SupportAccessEvent {
  return {
    id: idOf(String(100 + number)),
    at: "2026-12-24T10:41:00.000Z",
    requestId: endedByShop.id,
    actorKind: "lumio_staff",
    actorName: "Intan Permata",
    action: `support_access.${action}`,
    details: null,
    ...changes,
  };
}

const failure = {
  operationId: idOf("201"),
  errorCode: "E-200003",
  deviceId: idOf("202"),
  deviceName: "Kasir A",
  outletId: idOf("203"),
  outletName: "Kemang",
};

/** All that happened with `endedByShop`, the newest first. */
export const supportEvents = [
  supportEvent(8, "end", {
    at: "2026-12-24T11:02:00.000Z",
    actorKind: "shop",
    actorName: "Rina Wijaya",
    details: { staffName: "Intan Permata" },
  }),
  supportEvent(7, "list_sales", {
    at: "2026-12-24T10:52:00.000Z",
    details: {
      outletId: idOf("203"),
      outletName: "Kemang",
      businessDateFrom: "2026-12-19",
      businessDateTo: "2026-12-19",
    },
  }),
  supportEvent(6, "open_failed_operation", {
    at: "2026-12-24T10:48:00.000Z",
    details: { ...failure, errorCode: "E-400002" },
  }),
  supportEvent(5, "open_failed_operation", {
    at: "2026-12-24T10:45:00.000Z",
    details: failure,
  }),
  supportEvent(4, "list_failed_operations", {
    at: "2026-12-24T10:44:00.000Z",
    details: { outletId: null, outletName: null },
  }),
  supportEvent(3, "open_sale", {
    at: "2026-12-24T10:42:00.000Z",
    details: { saleId: idOf("204"), receiptNumber: "SDR-A-000418" },
  }),
  supportEvent(2, "list_sales", {
    details: {
      outletId: null,
      outletName: null,
      businessDateFrom: "2026-12-20",
      businessDateTo: "2026-12-24",
    },
  }),
  supportEvent(1, "allow", {
    at: "2026-12-24T07:56:00.000Z",
    actorKind: "shop",
    actorName: "Rina Wijaya",
    details: {
      staffName: "Intan Permata",
      expiresAt: "2026-12-25T07:56:00.000Z",
    },
  }),
  supportEvent(0, "request", {
    at: "2026-12-24T07:40:00.000Z",
    details: { reason: endedByShop.reason },
  }),
];

/** The page of these requests that a request for the list asks for. */
export function listRequests(requests: SupportAccessRequest[], url: URL) {
  const state = url.searchParams.get("state");
  return toPage(
    requests.filter((each) => !state || each.state === state),
    url,
  );
}

/** The part of these entries that a request for the history asks for. */
export function listSupportEvents(
  events: SupportAccessEvent[],
  { searchParams: asked }: URL,
) {
  const found = events.filter(
    ({ requestId }) => requestId === asked.get("requestId"),
  );
  const start = Number(asked.get("cursor"));
  const end = start + Number(asked.get("limit"));
  const hasMore = end < found.length;
  return {
    result: found.slice(start, end),
    meta: { hasMore, nextCursor: hasMore ? String(end) : undefined },
  };
}
