import type { Shift } from "../lib/api/generated/model/index.valibot.ts";
import { minutesAgo, sunday } from "./now.ts";

/** An outlet of the API, or one in view, which can be on another date. */
type OutletOfShift = { id: string; today?: string };

const budi = { id: "budi", name: "Budi Santoso" };

export function openShift(
  { id: outletId, today = sunday }: OutletOfShift,
  changes: Partial<Shift> = {},
): Shift {
  return {
    id: `${outletId} open`,
    outletId,
    deviceId: "till",
    deviceName: "Kasir A",
    status: "open",
    businessDate: today,
    openedAt: minutesAgo(600),
    openReceivedAt: minutesAgo(600),
    openedBy: budi,
    openingFloat: 500_000,
    expectedCash: 500_000,
    closedAt: null,
    closeReceivedAt: null,
    closedBy: null,
    closeSource: null,
    forceCloseNote: null,
    countedCash: null,
    cashDifference: null,
    flags: [],
    ...changes,
  };
}

/** Null for a shift that was closed without a count. */
export function closedShift(
  outlet: OutletOfShift,
  cashDifference: number | null,
  changes: Partial<Shift> = {},
): Shift {
  return openShift(outlet, {
    id: `${outlet.id} ${cashDifference}`,
    status: "closed",
    closedAt: minutesAgo(60),
    closeReceivedAt: minutesAgo(60),
    closedBy: budi,
    closeSource: "device",
    countedCash: cashDifference === null ? null : 500_000 + cashDifference,
    cashDifference,
    ...changes,
  });
}
