import type {
  Staff,
  Tenant,
} from "../lib/api/generated/model/index.valibot.ts";

const id = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c9d";
const createdAt = "2026-12-19T09:00:00.000Z";

export function tenant(changes: Partial<Tenant> = {}): Tenant {
  return {
    id,
    name: "Kopi Senja",
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

export function staff(changes: Partial<Staff> = {}): Staff {
  return {
    id,
    name: "Rina Wijaya",
    roleId: id,
    hasAllOutlets: true,
    outletIds: [],
    isActive: true,
    hasBackOfficeAccess: true,
    isPinSet: false,
    lockState: "none",
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}
