import type {
  LegalEntity,
  Outlet,
} from "../lib/api/generated/model/index.valibot.ts";
import type { OutletWithPrefix } from "../lib/receipt-prefix.ts";
import { sunday } from "./now.ts";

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
    currentBusinessDate: sunday,
    isActive: true,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

/** As an API after v0.2.0 sends it. */
export function withPrefix(
  each: Outlet,
  receiptPrefix: string | null,
): OutletWithPrefix {
  return { ...each, receiptPrefix };
}

export function legalEntity(id: string, name: string): LegalEntity {
  return { id, name, createdAt, updatedAt: createdAt };
}

const idWith = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c${end}`;

// The legal entities and the outlets of the business that the design draws.
export const senjaBali = legalEntity(idWith("b0"), "CV Senja Bali");
export const nusantara = legalEntity(idWith("b1"), "PT Kopi Senja Nusantara");
export const bintaro = outlet(idWith("a0"), {
  name: "Kopi Senja · Bintaro",
  address: "Jl. Bintaro Utama 3A No. 21, Tangerang Selatan",
  legalEntityId: nusantara.id,
});
export const denpasar = outlet(idWith("a1"), {
  name: "Kopi Senja · Denpasar",
  address: "Jl. Teuku Umar No. 45, Denpasar",
  timeZone: "Asia/Makassar",
});
export const kemang = outlet(idWith("a2"), {
  name: "Kopi Senja · Kemang",
  address: "Jl. Kemang Raya No. 8, Jakarta Selatan",
  legalEntityId: nusantara.id,
});
export const sudirman = outlet(idWith("a3"), {
  name: "Kopi Senja · Sudirman",
  address: "Jl. Jend. Sudirman No. 12, Jakarta Pusat",
  phone: "021 5790 1234",
  legalEntityId: nusantara.id,
});

/** On the page Outlet some of them have a day of their own, and one is closed. */
export const outletsAsListed = [
  { ...bintaro, isActive: false },
  {
    ...denpasar,
    businessDayCutoff: "03:00",
    // The 21st at 03.00 in Denpasar, a day after the design was drawn.
    businessDayEffectiveFrom: "2026-12-20T19:00:00.000Z",
  },
  { ...kemang, businessDayCutoff: "02:00" },
  sudirman,
];
