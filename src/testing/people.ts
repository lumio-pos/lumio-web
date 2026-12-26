import type {
  Invitation,
  Staff,
} from "../lib/api/generated/model/index.valibot.ts";
import { kemang, sudirman } from "./outlets.ts";
import {
  cashierRole,
  managerRole,
  ownerRole,
  seniorCashierRole,
} from "./roles.ts";
import { staff } from "./staff.ts";

// The people of the business that the design draws.
const idOf = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c${end}`;
const worker = (end: string, name: string, changes: Partial<Staff>) =>
  staff({
    id: idOf(end),
    name,
    roleId: cashierRole.id,
    hasAllOutlets: false,
    outletIds: [sudirman.id],
    hasBackOfficeAccess: false,
    isPinSet: true,
    ...changes,
  });
/** The person of the session. */
export const rina = staff({ roleId: ownerRole.id, isPinSet: true });
export const budi = worker("d1", "Budi Santoso", { roleId: managerRole.id });
export const sari = worker("d2", "Sari Dewi", {});
export const andi = worker("d3", "Andi Pratama", {
  outletIds: [kemang.id, sudirman.id],
  lockState: "hard",
});
export const dewi = worker("d4", "Dewi Lestari", {
  outletIds: [kemang.id],
  isPinSet: false,
});
export const yoga = worker("d5", "Yoga Saputra", {
  roleId: seniorCashierRole.id,
  outletIds: [kemang.id],
});
export const fajar = worker("d6", "Fajar Nugroho", { isActive: false });
export const maya = worker("d7", "Maya Anggraini", {
  roleId: managerRole.id,
  outletIds: [kemang.id],
  hasBackOfficeAccess: true,
  isActive: false,
});
export const everybody = [andi, budi, dewi, fajar, maya, rina, sari, yoga];
/** Not accepted yet. */
export const budisInvitation: Invitation = {
  id: idOf("f1"),
  staffId: budi.id,
  email: "budi.santoso@gmail.com",
  status: "pending",
  expiresAt: "2026-12-27T09:00:00.000Z",
  createdByStaffId: rina.id,
  createdAt: "2026-12-20T09:00:00.000Z",
};

/** The page of these people that a request for the list asks for. */
export function listed(people: Staff[], asked: URLSearchParams) {
  const outletId = asked.get("outletId");
  const isActive = asked.get("isActive");
  const found = people.filter(
    (person) =>
      (isActive === null || String(person.isActive) === isActive) &&
      (outletId === null ||
        person.hasAllOutlets ||
        person.outletIds.includes(outletId)),
  );
  const pageSize = Number(asked.get("pageSize"));
  const start = (Number(asked.get("page")) - 1) * pageSize;
  return { rows: found.slice(start, start + pageSize), total: found.length };
}
