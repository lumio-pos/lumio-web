import type { Session } from "../../lib/api/generated/model/index.valibot.ts";

/**
 * Whether the person gets the form for the first outlet in place of Beranda. It
 * has no sidebar, so nobody may land there who cannot save it.
 */
export function needsFirstOutlet({
  permissions,
  outletIds,
  hasAllOutlets,
  subscriptionStatus,
}: Session): boolean {
  return (
    outletIds.length === 0 &&
    permissions.includes("outlets.manage") &&
    // A person of some outlets cannot add one.
    hasAllOutlets &&
    subscriptionStatus.sellingAllowed
  );
}
