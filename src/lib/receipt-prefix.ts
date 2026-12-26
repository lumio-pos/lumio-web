import type { Outlet } from "./api/generated/model/index.valibot.ts";

/**
 * `Outlet` of the first contract after v0.2.0. Goes away when `openapi.json` has
 * the field. An API of v0.2.0 does not send it, and ignores it in a change.
 */
export type OutletWithPrefix = Outlet & {
  /** Null when each tablet makes it from the name of the outlet. */
  receiptPrefix?: string | null;
};

/** A receipt number as a tablet with this letter writes it. */
export function exampleReceiptNumber(prefix: string, deviceLetter: string) {
  return `${prefix}-${deviceLetter}-000001`;
}
