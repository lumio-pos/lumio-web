import type { AuditEvent } from "../lib/api/generated/model/index.valibot.ts";
import { barTill, frontTill, newTill } from "./devices.ts";
import { now } from "./now.ts";
import { kemang, sudirman } from "./outlets.ts";
import { andi, rina, sari, yoga } from "./people.ts";
import { milkCoffee } from "./products.ts";
import { beans, milk } from "./stock.ts";

const idOf = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b95${end}`;

/** An entry of the owner in the back office, unless the changes say otherwise. */
export function auditEvent(
  action: string,
  changes: Partial<AuditEvent> = {},
): AuditEvent {
  return {
    id: idOf("00"),
    at: now.toISOString(),
    actorStaffId: rina.id,
    actorDeviceId: null,
    action,
    entityType: action.split(".")[0],
    entityId: idOf("ff"),
    before: null,
    after: null,
    ...changes,
  };
}

export const priceChange = auditEvent("item.update", {
  id: idOf("03"),
  at: "2026-12-20T07:10:22.000Z",
  entityId: milkCoffee.id,
  before: { price: 22_000 },
  after: { price: 23_000 },
});
/** The contract names the event and not the action, so this one is made up. */
export const pinLock = auditEvent("staff.pin_locked", {
  id: idOf("04"),
  at: "2026-12-20T06:47:05.000Z",
  actorStaffId: null,
  actorDeviceId: barTill.id,
  entityId: andi.id,
  after: { event: "hard_lock" },
});

/** The log that the design draws, the newest first. */
export const auditEvents = [
  auditEvent("waste_entry.create", {
    id: idOf("01"),
    after: {
      outletId: kemang.id,
      itemId: milk.id,
      quantity: "500",
      reason: "expired",
      note: null,
    },
  }),
  auditEvent("sale.create", {
    id: idOf("02"),
    at: "2026-12-20T07:28:00.000Z",
    actorStaffId: sari.id,
    actorDeviceId: frontTill.id,
    after: {
      outletId: sudirman.id,
      receiptNumber: "SDR-A-001204",
      totalAmount: 52_000,
    },
  }),
  priceChange,
  pinLock,
  auditEvent("staff.pin_set", {
    id: idOf("05"),
    at: "2026-12-20T06:20:00.000Z",
    entityId: yoga.id,
    before: { isPinSet: true, lockState: "none" },
    after: { isPinSet: true, lockState: "none" },
  }),
  auditEvent("device.enrol", {
    id: idOf("06"),
    at: "2026-12-20T04:02:00.000Z",
    actorStaffId: null,
    actorDeviceId: newTill.id,
    entityId: newTill.id,
    after: {
      name: newTill.name,
      outletId: kemang.id,
      deviceLetter: newTill.deviceLetter,
    },
  }),
  auditEvent("stock_receipt.create", {
    id: idOf("07"),
    at: "2026-12-20T02:12:00.000Z",
    after: {
      outletId: kemang.id,
      reference: null,
      lines: [{ itemId: milk.id, quantity: "12000" }],
    },
  }),
  auditEvent("stock_adjustment.create", {
    id: idOf("08"),
    at: "2026-12-19T14:40:00.000Z",
    after: {
      outletId: kemang.id,
      itemId: beans.id,
      quantityDelta: "-250",
      reason: "correction",
      note: null,
    },
  }),
  auditEvent("role.update", {
    id: idOf("09"),
    at: "2026-12-19T10:04:00.000Z",
    // Nobody has this role any more, and it is deleted.
    entityId: idOf("e1"),
    before: { permissions: ["sales.sell"] },
    after: { permissions: ["sales.sell", "sales.refund"] },
  }),
];

/** The part of these entries that a request for the log asks for. */
export function listEvents(events: AuditEvent[], asked: URLSearchParams) {
  const isAsked = (name: string, value: string | null) =>
    !asked.has(name) || asked.get(name) === value;
  const found = events.filter(
    (event) =>
      event.at >= (asked.get("from") ?? "") &&
      event.at < (asked.get("to") ?? "9") &&
      isAsked("entityType", event.entityType) &&
      isAsked("entityId", event.entityId) &&
      isAsked("actorStaffId", event.actorStaffId) &&
      isAsked("actorDeviceId", event.actorDeviceId) &&
      isAsked("action", event.action),
  );
  const start = Number(asked.get("cursor"));
  const end = start + Number(asked.get("limit"));
  const hasMore = end < found.length;
  return {
    result: found.slice(start, end),
    meta: { hasMore, nextCursor: hasMore ? String(end) : undefined },
  };
}
