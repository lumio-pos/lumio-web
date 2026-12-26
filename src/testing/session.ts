import type { Session } from "../lib/api/generated/model/index.valibot.ts";

const id = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c9d";

export function session(changes: Partial<Session> = {}): Session {
  return {
    accountId: id,
    tenantId: id,
    staffId: id,
    staffName: "Rina Wijaya",
    email: "siti@warungsiti.example",
    csrfToken: "a".repeat(64),
    idleExpiresAt: "2026-12-19T09:30:00.000Z",
    expiresAt: "2026-12-19T21:00:00.000Z",
    role: { id, name: "Owner" },
    permissions: ["reports.view", "outlets.view", "staff.view"],
    outletIds: [id],
    hasAllOutlets: true,
    subscriptionStatus: {
      state: "trial",
      sellingAllowed: true,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
    ...changes,
  };
}
