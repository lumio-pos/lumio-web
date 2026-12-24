import type { Permission } from "../../lib/api/generated/model/index.valibot.ts";

/**
 * What a permission is of no use without: whoever changes something has to see
 * it. The notes of the permissions name the pairs for the person.
 */
const needs: Partial<Record<Permission, Permission[]>> = {
  "sales.refund": ["sales.view"],
  "shifts.force-close": ["shifts.view"],
  "reports.export": ["reports.view"],
  "catalogue.manage": ["catalogue.view"],
  "recipes.manage": ["catalogue.view"],
  "stock.manage": ["stock.view"],
  "tenders.manage": ["selling-settings.view"],
  "bill-settings.manage": ["selling-settings.view"],
  "discounts.manage": ["selling-settings.view"],
  "receipt-settings.manage": ["selling-settings.view"],
  "staff.manage": ["staff.view", "roles.view"],
  "devices.manage": ["devices.view"],
  "printers.manage": ["devices.view", "selling-settings.view"],
  "outlets.manage": ["outlets.view"],
  "billing.manage": ["billing.view"],
};

const withNeeds = (permission: Permission) => [
  permission,
  ...(needs[permission] ?? []),
];

/** Adds the permissions, and with them what they need. */
export function tick(held: Permission[], added: Permission[]): Permission[] {
  return [...new Set([...held, ...added.flatMap(withNeeds)])];
}

/** Takes the permissions away, and with them what needs them. */
export function clear(held: Permission[], removed: Permission[]): Permission[] {
  return held.filter(
    (permission) =>
      !withNeeds(permission).some((each) => removed.includes(each)),
  );
}

/** Those of the held ones that need this one. */
export function whatNeeds(
  permission: Permission,
  held: Permission[],
): Permission[] {
  return held.filter((each) => needs[each]?.includes(permission));
}

/** Nobody can give a role a permission that they lack themselves. */
export function canGive(own: Permission[], permission: Permission): boolean {
  return withNeeds(permission).every((each) => own.includes(each));
}
