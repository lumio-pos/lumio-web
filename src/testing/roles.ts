import type { Role } from "../lib/api/generated/model/index.valibot.ts";
import { kemang, sudirman } from "./outlets.ts";
import { allPermissions, without } from "./permissions.ts";
import { staff } from "./staff.ts";

const createdAt = "2026-12-01T02:00:00.000Z";
const idOf = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8${end}`;

export function role(changes: Partial<Role> = {}): Role {
  return {
    id: idOf("d00"),
    name: "Kasir",
    isOwner: false,
    permissions: ["sales.sell"],
    version: 1,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

// The roles of the business that the design draws, in the order they were made.
export const ownerRole = role({
  id: idOf("d01"),
  name: "Pemilik",
  isOwner: true,
  permissions: allPermissions,
});
export const managerRole = role({
  id: idOf("d02"),
  name: "Manajer",
  // The design says only how many, and that no area but the billing is missing.
  permissions: without(
    "roles.manage",
    "billing.view",
    "billing.manage",
    "costs.view",
    "support-access.manage",
  ),
});
export const cashierRole = role({
  id: idOf("d03"),
  name: "Kasir",
  permissions: [
    "sales.sell",
    "shifts.open",
    "shifts.close",
    "shifts.cash-movement",
  ],
});
export const seniorCashierRole = role({
  id: idOf("d04"),
  name: "Kasir senior",
  permissions: [
    ...cashierRole.permissions,
    "sales.manual-discount",
    "sales.refund",
    "sales.view",
    "shifts.view",
  ],
  updatedAt: "2026-12-18T07:20:00.000Z",
});
export const roles = [ownerRole, managerRole, cashierRole, seniorCashierRole];

// Who holds them.
const inKemang = { hasAllOutlets: false, outletIds: [kemang.id] };
export const rina = staff({ id: idOf("e01"), roleId: ownerRole.id });
export const budi = staff({
  ...inKemang,
  id: idOf("e02"),
  name: "Budi Santoso",
  roleId: managerRole.id,
});
export const andi = staff({
  ...inKemang,
  id: idOf("e03"),
  name: "Andi Pratama",
  roleId: cashierRole.id,
});
export const dewi = staff({
  id: idOf("e04"),
  name: "Dewi Lestari",
  roleId: cashierRole.id,
  hasAllOutlets: false,
  outletIds: [sudirman.id],
});
export const sari = staff({
  ...inKemang,
  id: idOf("e05"),
  name: "Sari Dewi",
  roleId: cashierRole.id,
});
export const yoga = staff({
  id: idOf("e06"),
  name: "Yoga Saputra",
  roleId: seniorCashierRole.id,
  hasAllOutlets: false,
  outletIds: [sudirman.id],
});
/** By name, as the API sends them. */
export const holders = [andi, budi, dewi, rina, sari, yoga];
/** Those that Budi may see. */
export const holdersInKemang = [andi, budi, sari];
