import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type { ExpenseCreate } from "../../../lib/api/generated/model/index.valibot.ts";

export const kindMessages = defineMessages({
  rent: { id: "reports.expenses.kind.rent", defaultMessage: "Sewa" },
  wages: { id: "reports.expenses.kind.wages", defaultMessage: "Gaji" },
  utilities: {
    id: "reports.expenses.kind.utilities",
    defaultMessage: "Listrik, air, internet",
  },
  other: { id: "reports.expenses.kind.other", defaultMessage: "Lainnya" },
});
const messages = defineMessages({
  noOutlet: {
    id: "reports.expenses.input.noOutlet",
    defaultMessage: "Pilih untuk siapa biaya ini.",
  },
  noDate: {
    id: "reports.expenses.input.noDate",
    defaultMessage: "Isi tanggalnya.",
  },
  afterToday: {
    id: "reports.expenses.input.afterToday",
    defaultMessage: "Pilih tanggal sampai hari ini.",
  },
  noKind: {
    id: "reports.expenses.input.noKind",
    defaultMessage: "Pilih jenis biaya.",
  },
  noAmount: {
    id: "reports.expenses.input.noAmount",
    defaultMessage: "Isi jumlahnya.",
  },
  zeroAmount: {
    id: "reports.expenses.input.zeroAmount",
    defaultMessage: "Jumlah paling kecil Rp 1.",
  },
  noteTooLong: {
    id: "reports.expenses.input.noteTooLong",
    defaultMessage: "Catatan terlalu panjang. Pakai maksimal 200 karakter.",
  },
  noteMissing: {
    id: "reports.expenses.input.noteMissing",
    defaultMessage: "Tulis catatan untuk jenis Lainnya.",
  },
});

export const kinds = ["rent", "wages", "utilities", "other"] as const;

/** The choice of no outlet. The API takes null for it. */
export const wholeBusiness = "business";

/** What the fields hold. */
export type ExpenseInput = {
  /** Null while nothing is chosen. */
  outletId: string | null;
  businessDate: string | undefined;
  kind: string | null;
  amount: number | null;
  note: string;
};

export type ExpenseValues = Omit<ExpenseCreate, "id">;

/**
 * Turns the fields into what the API takes. The reports of an outlet end on its
 * today, so a later cost would be in none of them.
 */
export function expenseSchema(
  intl: IntlShape,
  todayAt: (outletId: string | null) => string,
) {
  return v.pipe(
    v.object({
      outletId: v.pipe(
        v.string(intl.formatMessage(messages.noOutlet)),
        v.transform((id) => (id === wholeBusiness ? null : id)),
      ),
      businessDate: v.string(intl.formatMessage(messages.noDate)),
      kind: v.picklist(kinds, intl.formatMessage(messages.noKind)),
      amount: v.pipe(
        v.number(intl.formatMessage(messages.noAmount)),
        v.minValue(1, intl.formatMessage(messages.zeroAmount)),
      ),
      note: v.pipe(
        v.string(),
        v.trim(),
        v.maxCodePoints(200, intl.formatMessage(messages.noteTooLong)),
        v.transform((text) => text || null),
      ),
    }),
    v.forward(
      v.partialCheck(
        [["outletId"], ["businessDate"]],
        ({ outletId, businessDate }) => businessDate <= todayAt(outletId),
        intl.formatMessage(messages.afterToday),
      ),
      ["businessDate"],
    ),
    v.forward(
      v.partialCheck(
        [["kind"], ["note"]],
        ({ kind, note }) => kind !== "other" || note !== null,
        intl.formatMessage(messages.noteMissing),
      ),
      ["note"],
    ),
  );
}
