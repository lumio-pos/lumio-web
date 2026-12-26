import type { Shift } from "../lib/api/generated/model/index.valibot.ts";
import { budisShift, sarisShift } from "./day-close.ts";
import { denpasar, kemang } from "./outlets.ts";
import { partOf } from "./stock.ts";

const id = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b${end}`;

/** Closed after midnight by the clock of Denpasar, with 5.000 too much. */
const lateShift: Shift = {
  ...budisShift,
  id: id("8e12"),
  outletId: denpasar.id,
  deviceId: id("8d12"),
  deviceName: "Kasir Depan",
  businessDate: "2026-12-18",
  openedAt: "2026-12-18T08:00:00.000Z",
  closedAt: "2026-12-18T16:30:00.000Z",
  openedBy: { id: id("8b03"), name: "Made Wirawan" },
  cashDifference: 5_000,
};
const evenShift: Shift = {
  ...budisShift,
  id: id("8e13"),
  outletId: kemang.id,
  businessDate: "2026-12-17",
  openedAt: "2026-12-17T01:00:00.000Z",
  closedAt: "2026-12-17T09:00:00.000Z",
  countedCash: 870_000,
  cashDifference: 0,
};
/** Closed in the back office. Its till named somebody nobody knows. */
const uncountedShift: Shift = {
  ...budisShift,
  id: id("8e14"),
  businessDate: "2026-12-16",
  openedAt: "2026-12-16T00:30:00.000Z",
  closedAt: "2026-12-16T09:15:00.000Z",
  openedBy: { id: id("8b04"), name: null },
  closeSource: "back_office",
  forceCloseNote: "Tablet rusak",
  countedCash: null,
  cashDifference: null,
};

/** Of several days and outlets, the newest first. */
export const shiftList = [
  sarisShift,
  budisShift,
  lateShift,
  evenShift,
  uncountedShift,
];

/** What the API answers to an address of the list. */
export function shiftsFor({ searchParams }: URL, shifts: Shift[] = shiftList) {
  const outletId = searchParams.get("outletId");
  const hasDifference = searchParams.get("hasCashDifference");
  const found = shifts.filter(
    ({ cashDifference, ...shift }) =>
      (outletId === null || outletId === shift.outletId) &&
      (hasDifference === null ||
        (cashDifference !== null &&
          String(cashDifference !== 0) === hasDifference)),
  );
  return partOf(found, searchParams);
}
