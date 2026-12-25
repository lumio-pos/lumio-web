import type { HomeOutlet } from "../features/home/outlets.ts";
import type {
  ItemSalesRow,
  Outlet,
  StockAlert,
} from "../lib/api/generated/model/index.valibot.ts";
import { device } from "./devices.ts";
import { minutesAgo, sunday } from "./now.ts";
import * as all from "./outlets.ts";
import { closedShift } from "./shifts.ts";

// The parts of the home page beside the sales, as the design draws them.

const inView = ({ id, name, timeZone }: Outlet): HomeOutlet => ({
  id,
  name,
  timeZone,
  today: sunday,
});
export const bintaro = inView(all.bintaro);
export const denpasar = inView(all.denpasar);
export const kemang = inView(all.kemang);
export const sudirman = inView(all.sudirman);
export const outlets = [bintaro, denpasar, kemang, sudirman];

/** An outlet of the API, or one in view, which can be on another date. */
type OutletOfRow = { id: string; today?: string };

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
    passThroughAmount: 0,
    costAmount: null,
    grossProfitAmount: null,
    uncostedAmount: null,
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
    isIngredient: true,
    unit: "pcs",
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

export const closedShifts = [closedShift(bintaro, -20_000)];
