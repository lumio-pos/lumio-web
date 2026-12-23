import type { Tender } from "../lib/api/generated/model/index.valibot.ts";

const createdAt = "2026-12-01T02:00:00.000Z";

export function tender(id: string, changes: Partial<Tender> = {}): Tender {
  return {
    id,
    kind: "edc_card",
    name: id,
    isActive: true,
    sortOrder: 0,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

// The payment methods that the design draws, in the order of the business.
const tenderId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8e${end}`;
export const cash = tender(tenderId("00"), { kind: "cash", name: "Tunai" });
export const bcaCard = tender(tenderId("01"), {
  name: "BCA EDC",
  sortOrder: 1,
});
export const bcaQris = tender(tenderId("02"), {
  kind: "edc_qris",
  name: "QRIS BCA",
  sortOrder: 2,
});
export const shopQris = tender(tenderId("03"), {
  kind: "static_qris",
  name: "QRIS statis toko",
  sortOrder: 3,
});
export const bcaTransfer = tender(tenderId("04"), {
  kind: "bank_transfer",
  name: "Transfer BCA",
  sortOrder: 4,
});
export const tenders = [cash, bcaCard, bcaQris, shopQris, bcaTransfer];
