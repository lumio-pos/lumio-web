import { defineMessages } from "react-intl";

/** Why the stock changed, as a person chooses it and the history tells it. */
export const reasonMessages = defineMessages({
  opening_balance: {
    id: "stock.reason.openingBalance",
    defaultMessage: "Stok awal",
  },
  correction: {
    id: "stock.reason.correction",
    defaultMessage: "Salah hitung",
  },
  expired: { id: "stock.reason.expired", defaultMessage: "Kedaluwarsa" },
  spoiled: { id: "stock.reason.spoiled", defaultMessage: "Basi" },
  damaged: { id: "stock.reason.damaged", defaultMessage: "Rusak" },
  mistake: { id: "stock.reason.mistake", defaultMessage: "Salah buat" },
  staff_meal: { id: "stock.reason.staffMeal", defaultMessage: "Makan staf" },
  other: { id: "stock.reason.other", defaultMessage: "Lainnya" },
});
