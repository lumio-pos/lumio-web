import type { Device } from "../lib/api/generated/model/index.valibot.ts";
import { minutesAgo } from "./now.ts";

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
    createdAt: "2026-12-01T02:00:00.000Z",
    updatedAt: "2026-12-01T02:00:00.000Z",
    ...changes,
  };
}
