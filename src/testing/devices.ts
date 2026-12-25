import type { Device } from "../lib/api/generated/model/index.valibot.ts";
import { minutesAgo } from "./now.ts";
import { kemang, sudirman } from "./outlets.ts";

/** A till that synced just now, unless the changes say something else. */
export function device(
  { id: outletId }: { id: string },
  changes: Partial<Device> = {},
): Device {
  return {
    id: `${outletId} ${changes.name ?? "Kasir A"}`,
    name: "Kasir A",
    outletId,
    deviceLetter: "A",
    state: "active",
    enrolledAt: "2026-12-01T02:00:00.000Z",
    lastContactAt: minutesAgo(0),
    lastSyncAt: minutesAgo(0),
    revokedAt: null,
    pendingOperationCount: 0,
    createdAt: "2026-12-01T02:00:00.000Z",
    updatedAt: "2026-12-01T02:00:00.000Z",
    ...changes,
  };
}

// The devices that the design draws.
const idWith = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8${end}`;
export const barTill = device(sudirman, {
  id: idWith("e01"),
  name: "Kasir bar",
  deviceLetter: "B",
  lastContactAt: minutesAgo(40),
  lastSyncAt: minutesAgo(40),
});
export const frontTill = device(sudirman, {
  id: idWith("e02"),
  name: "Kasir depan",
  enrolledAt: "2026-12-02T02:12:00.000Z",
  lastContactAt: minutesAgo(2),
  lastSyncAt: minutesAgo(2),
});
export const revokedTill = device(sudirman, {
  id: idWith("e03"),
  name: "Kasir lama",
  deviceLetter: "C",
  state: "revoked",
  enrolledAt: "2026-10-05T03:30:00.000Z",
  lastContactAt: "2026-12-03T14:15:00.000Z",
  lastSyncAt: "2026-12-03T14:15:00.000Z",
  revokedAt: "2026-12-03T14:20:00.000Z",
});
export const newTill = device(kemang, {
  id: idWith("e04"),
  name: "Kasir utama",
  enrolledAt: minutesAgo(30),
  lastSyncAt: null,
});
export const lockedTill = device(kemang, {
  id: idWith("e05"),
  name: "Tablet cadangan",
  deviceLetter: "B",
  state: "locked",
  enrolledAt: "2026-11-28T07:05:00.000Z",
  lastContactAt: "2026-12-12T11:40:00.000Z",
  lastSyncAt: "2026-12-12T11:40:00.000Z",
});
/** By name, as the API lists them. */
export const tills = [barTill, frontTill, revokedTill, newTill, lockedTill];
