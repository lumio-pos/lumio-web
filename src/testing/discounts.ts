import type { Discount } from "../lib/api/generated/model/index.valibot.ts";

const createdAt = "2026-12-01T02:00:00.000Z";

/** 10 percent of one item. */
export function discount(
  id: string,
  changes: Partial<Discount> = {},
): Discount {
  return {
    id,
    name: `Diskon ${id}`,
    kind: "percent",
    percent: "10",
    amount: null,
    scope: "line",
    requiresBeneficiary: false,
    isActive: true,
    startsOn: null,
    endsOn: null,
    buyQuantity: null,
    getQuantity: null,
    itemIds: null,
    createdAt,
    updatedAt: createdAt,
    ...changes,
  };
}

// The discounts that the design draws.
const discountId = (end: string) => `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d${end}`;
export const employeeDiscount = discount(discountId("00"), {
  name: "Diskon karyawan",
  percent: "30",
  scope: "order",
  requiresBeneficiary: true,
});
export const birthdayDiscount = discount(discountId("01"), {
  name: "Gratis croissant ulang tahun",
  percent: "100",
});
export const happyHour = discount(discountId("02"), {
  name: "Happy hour",
  percent: "20",
});
export const memberDiscount = discount(discountId("03"), {
  name: "Member Kopi Senja",
  kind: "amount",
  percent: null,
  amount: 5000,
  scope: "order",
});
export const openingDiscount = discount(discountId("04"), {
  name: "Promo pembukaan Kemang",
  percent: "15",
  scope: "order",
  isActive: false,
});
/** In the order of the design, which is the one of the API. */
export const discounts = [
  employeeDiscount,
  birthdayDiscount,
  happyHour,
  memberDiscount,
  openingDiscount,
];
