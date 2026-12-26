import type { SubscriptionStatus } from "./api/generated/model/index.valibot.ts";

/**
 * Since when Lumio has suspended the business. Null when it has not. A payment
 * does not end it, so nobody may be sent to pay for it. An API up to v0.3.0
 * leaves the field out.
 */
export function suspendedSince({
  suspendedAt = null,
}: SubscriptionStatus): string | null {
  return suspendedAt;
}
