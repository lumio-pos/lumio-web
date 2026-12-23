import type { HomeOutlet } from "../features/home/outlets.ts";
import type {
  Device,
  ItemSalesRow,
  Outlet,
  Shift,
  StockAlert,
} from "../lib/api/generated/model/index.valibot.ts";
import * as sales from "./sales.ts";

// The parts of the home page beside the sales, as the design draws them, on
// Sunday 20 December 2026 at 14.32.
export const now = new Date("2026-12-20T07:32:00.000Z");
const sunday = "2026-12-20";

const inView = ({ id, name, timeZone }: Outlet): HomeOutlet => ({
  id,
  name,
  timeZone,
  today: sunday,
});
export const bintaro = inView(sales.bintaro);
export const denpasar = inView(sales.denpasar);
export const kemang = inView(sales.kemang);
export const sudirman = inView(sales.sudirman);
export const outlets = [bintaro, denpasar, kemang, sudirman];

/** An outlet of the API, or one in view, which can be on another date. */
type OutletOfRow = { id: string; today?: string };

/** The instant that is so many minutes before `now`, as the API writes it. */
export function minutesAgo(minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

/** A till that synced just now, unless the changes say something else. */
export function device(
  { id: outletId }: OutletOfRow,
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

export const devices = [
  device(bintaro, { lastSyncAt: minutesAgo(2) }),
  device(denpasar, { lastSyncAt: minutesAgo(1) }),
  device(kemang),
  device(sudirman),
  device(sudirman, { name: "Kasir B", lastSyncAt: minutesAgo(26 * 60) }),
];

/** The sales of one product at the outlet on its today. */
export function itemSales(
  { id: outletId, today = sunday }: OutletOfRow,
  itemName: string,
  quantity: number,
  itemsAmount: number,
  changes: Partial<ItemSalesRow> = {},
): ItemSalesRow {
  return {
    businessDate: today,
    outletId,
    itemId: itemName,
    itemName,
    quantity,
    itemsAmount,
    discountAmount: 0,
    ...changes,
  };
}

export const itemsOfToday = [
  itemSales(bintaro, "Es Kopi Susu Gula Aren", 30, 660_000),
  itemSales(kemang, "Es Kopi Susu Gula Aren", 34, 748_000),
  itemSales(kemang, "Americano", 38, 684_000),
  itemSales(sudirman, "Nasi Goreng Kampung Telur Mata Sapi", 21, 672_000),
  itemSales(
    denpasar,
    "Croissant Cokelat Almond dengan Taburan Gula Halus",
    19,
    532_000,
  ),
  // The fifth, which the card leaves out.
  itemSales(denpasar, "Teh Tarik", 12, 216_000),
];

export const low = { isLow: true, isNegative: false };
export const negative = { isLow: true, isNegative: true };

export function stockAlert(
  { id: outletId }: OutletOfRow,
  itemName: string,
  level: { isLow: boolean; isNegative: boolean },
): StockAlert {
  return {
    outletId,
    itemId: itemName,
    itemName,
    onHand: level.isNegative ? "-1" : "2",
    lowStockThreshold: level.isLow ? "5" : null,
    ...level,
  };
}

export const stockAlerts = [
  stockAlert(kemang, "Cup plastik 16 oz", negative),
  stockAlert(kemang, "Gula aren", low),
  stockAlert(kemang, "Susu segar", low),
];

/** Null for a shift that was closed without a count. */
export function closedShift(
  { id: outletId, today = sunday }: OutletOfRow,
  cashDifference: number | null,
  changes: Partial<Shift> = {},
): Shift {
  return {
    id: `${outletId} ${cashDifference}`,
    outletId,
    deviceId: "till",
    deviceName: "Kasir A",
    status: "closed",
    businessDate: today,
    openedAt: minutesAgo(600),
    openReceivedAt: minutesAgo(600),
    openedBy: { id: "budi", name: "Budi Santoso" },
    openingFloat: 500_000,
    expectedCash: 500_000,
    closedAt: minutesAgo(60),
    closeReceivedAt: minutesAgo(60),
    closedBy: { id: "budi", name: "Budi Santoso" },
    closeSource: "device",
    countedCash: cashDifference === null ? null : 500_000 + cashDifference,
    cashDifference,
    flags: [],
    ...changes,
  };
}

export const closedShifts = [closedShift(bintaro, -20_000)];
