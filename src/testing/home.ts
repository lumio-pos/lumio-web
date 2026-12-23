import type { HomeOutlet } from "../features/home/outlets.ts";
import type {
  Device,
  ItemSalesRow,
  Outlet,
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
