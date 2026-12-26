import type { SubscriptionStatus } from "./api/generated/model/index.valibot.ts";

/**
 * `SubscriptionStatus` of the first contract that has LUM-357. Goes away when
 * `openapi.json` has the field. An API before that does not send it.
 */
export type StatusWithSuspension = SubscriptionStatus & {
  /** Null while Lumio has not suspended the business. */
  suspendedAt?: string | null;
};

/**
 * Since when Lumio has suspended the business. Null when it has not. A payment
 * does not end it, so nobody may be sent to pay for it.
 */
export function suspendedSince({
  suspendedAt = null,
}: StatusWithSuspension): string | null {
  return suspendedAt;
}
