import type {
  BillSettings,
  OutletBillSettings,
} from "../lib/api/generated/model/index.valibot.ts";

/** What the design draws: 10 percent on top of the prices. */
export function billSettings(
  changes: Partial<BillSettings> = {},
): BillSettings {
  return {
    pbjtRate: "10",
    isTaxInclusive: false,
    updatedAt: "2026-12-19T09:00:00.000Z",
    ...changes,
  };
}

/** Null while the outlet follows the business. */
export function outletBillSettings(
  outletId: string,
  pbjtRate: string | null,
): OutletBillSettings {
  return { outletId, pbjtRate, updatedAt: "2026-12-19T09:00:00.000Z" };
}
