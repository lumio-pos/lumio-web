import type { Outlet } from "../lib/api/generated/model/index.valibot.ts";

const createdAt = "2026-12-01T02:00:00.000Z";

export function outlet(id: string, changes: Partial<Outlet> = {}): Outlet {
  return {
    id,
    name: `Kopi Senja · ${id}`,
    address: null,
    phone: null,
    legalEntityId: null,
    timeZone: "Asia/Jakarta",
    businessDayCutoff: "00:00",
    businessDayEffectiveFrom: null,
    isActive: true,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

// The outlets of the business that the design draws.
const outletId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c${end}`;
export const bintaro = outlet(outletId("a0"), { name: "Kopi Senja · Bintaro" });
export const denpasar = outlet(outletId("a1"), {
  name: "Kopi Senja · Denpasar",
  timeZone: "Asia/Makassar",
});
export const kemang = outlet(outletId("a2"), { name: "Kopi Senja · Kemang" });
export const sudirman = outlet(outletId("a3"), {
  name: "Kopi Senja · Sudirman",
});
