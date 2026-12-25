import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type {
  RefundCreate,
  RefundLineCreate,
  Sale,
  Shift,
  Tender,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { parseDecimal } from "../../../lib/decimal.ts";
import { refundReasons, stockActions, stockQuestions } from "./labels.ts";
import {
  refundAmount,
  type LineToRefund,
  refundLines,
  type SaleKinds,
} from "./refund-rules.ts";

const messages = defineMessages({
  noLine: {
    id: "reports.refund.input.noLine",
    defaultMessage: "Pilih item yang direfund.",
  },
  noReason: {
    id: "reports.refund.input.noReason",
    defaultMessage: "Pilih alasan.",
  },
  noTender: {
    id: "reports.refund.input.noTender",
    defaultMessage: "Pilih metode.",
  },
  noShift: {
    id: "reports.refund.input.noShift",
    defaultMessage: "Pilih shift.",
  },
  referenceTooLong: {
    id: "reports.refund.input.referenceTooLong",
    defaultMessage: "Maksimal 64 karakter.",
  },
  noteTooLong: {
    id: "reports.refund.input.noteTooLong",
    defaultMessage: "Maksimal 500 karakter.",
  },
});
const quantityMessages = defineMessages<{ wrong: { left: number } }>({
  wrong: {
    id: "reports.refund.input.wrongQuantity",
    defaultMessage: "Isi 1 sampai {left, number}.",
  },
});
/** Also for when the API misses it. */
export const noteMissingMessage = defineMessage({
  id: "reports.refund.input.noteMissing",
  defaultMessage: "Tulis catatan untuk alasan lainnya.",
});

/** What the person may choose from. The lists can change while the form is open. */
export type RefundChoices = {
  sale: Sale;
  saleKinds: SaleKinds;
  tenders: Pick<Tender, "id" | "kind" | "name">[];
  /** The open ones of the outlet. */
  shifts: Shift[];
};

/** What the fields of a refund hold. */
export type RefundInput = {
  /** One for each line of the receipt, in its order. */
  lines: {
    isChosen: boolean;
    /** As typed. */
    quantity: string;
    stockAction: string | null;
  }[];
  reason: string | null;
  tenderId: string | null;
  shiftId: string | null;
  referenceNumber: string;
  note: string;
};

export function newRefundInput({
  sale,
  saleKinds,
  tenders,
  shifts,
}: RefundChoices): RefundInput {
  const lines = refundLines(sale, saleKinds);
  const refundable = lines.filter(({ left }) => left > 0);
  const paidWith = sale.tenders.find(({ tenderId }) =>
    tenders.some(({ id }) => id === tenderId),
  );
  const shift =
    shifts.find(({ id }) => id === sale.shiftId) ??
    (shifts.length === 1 ? shifts[0] : undefined);
  return {
    lines: lines.map((line) => ({
      isChosen: refundable.length === 1 && refundable[0] === line,
      quantity: String(line.left),
      stockAction: null,
    })),
    reason: null,
    tenderId: paidWith?.tenderId ?? null,
    shiftId: shift?.id ?? null,
    referenceNumber: "",
    note: "",
  };
}

/** Turns the input into what the API takes. Its id comes from the receipt. */
export function refundSchema(
  intl: IntlShape,
  { sale, saleKinds, tenders, shifts }: RefundChoices,
) {
  const isCash = (tenderId: string) =>
    tenders.some(({ id, kind }) => id === tenderId && kind === "cash");
  return v.pipe(
    v.object({
      lines: v.pipe(
        v.tuple(
          refundLines(sale, saleKinds).map((line) => lineSchema(intl, line)),
        ),
        v.transform((lines) => lines.filter((line) => line !== null)),
        v.minLength(1, intl.formatMessage(messages.noLine)),
      ),
      reason: v.picklist(refundReasons, intl.formatMessage(messages.noReason)),
      tenderId: v.picklist(
        tenders.map(({ id }) => id),
        intl.formatMessage(messages.noTender),
      ),
      shiftId: v.nullable(v.string()),
      referenceNumber: optionalText(),
      note: v.pipe(
        optionalText(),
        v.check(
          (note) => fits(note, 500),
          intl.formatMessage(messages.noteTooLong),
        ),
      ),
    }),
    // Each method has one of the next two fields. What the other one still holds
    // is out of sight and does not count.
    v.forward(
      v.partialCheck(
        [["tenderId"], ["shiftId"]],
        ({ tenderId, shiftId }) =>
          !isCash(tenderId) || shifts.some(({ id }) => id === shiftId),
        intl.formatMessage(messages.noShift),
      ),
      ["shiftId"],
    ),
    v.forward(
      v.partialCheck(
        [["tenderId"], ["referenceNumber"]],
        ({ tenderId, referenceNumber }) =>
          isCash(tenderId) || fits(referenceNumber, 64),
        intl.formatMessage(messages.referenceTooLong),
      ),
      ["referenceNumber"],
    ),
    v.forward(
      v.partialCheck(
        [["reason"], ["note"]],
        ({ reason, note }) => reason !== "other" || note !== null,
        intl.formatMessage(noteMissingMessage),
      ),
      ["note"],
    ),
    v.transform((input): Omit<RefundCreate, "id"> => ({
      ...input,
      shiftId: isCash(input.tenderId) ? input.shiftId : null,
      referenceNumber: isCash(input.tenderId) ? null : input.referenceNumber,
    })),
  );
}

/** Gives a line of the refund, or null for one that is not paid back. */
function lineSchema(intl: IntlShape, { line, part, left }: LineToRefund) {
  const unused = { quantity: v.string(), stockAction: v.nullable(v.string()) };
  // It was chosen before somebody else paid the rest of it back, or it is one
  // for the till.
  if (left === 0) {
    return v.pipe(
      v.object({ isChosen: v.boolean(), ...unused }),
      v.transform(() => null),
    );
  }
  return v.variant("isChosen", [
    v.pipe(
      v.object({ isChosen: v.literal(false), ...unused }),
      v.transform(() => null),
    ),
    v.pipe(
      v.object({
        isChosen: v.literal(true),
        quantity: v.pipe(
          v.string(),
          v.transform((text) => toUnits(text, left)),
          v.number(intl.formatMessage(quantityMessages.wrong, { left })),
        ),
        stockAction: v.picklist(
          stockActions,
          intl.formatMessage(stockQuestions[part].missing),
        ),
      }),
      v.transform(({ quantity, stockAction }): RefundLineCreate => ({
        saleLineId: line.id,
        quantity,
        stockAction,
      })),
    ),
  ]);
}

/** The number typed, or null when it is not 1 to what is left. */
function toUnits(text: string, left: number): number | null {
  const typed = parseDecimal(text, { decimals: 0, hasThousands: true });
  if (!("value" in typed)) return null;
  const units = Number(typed.value);
  return units >= 1 && units <= left ? units : null;
}

const optionalText = () =>
  v.pipe(
    v.string(),
    v.trim(),
    v.transform((text) => text || null),
  );

/** The API counts characters, and an emoji is one. */
const fits = (text: string | null, length: number) =>
  text === null || [...text].length <= length;

/**
 * What is paid back for each line that is chosen. One with a wrong quantity
 * does not count yet.
 */
export function chosenAmounts(input: RefundInput, lines: LineToRefund[]) {
  return lines.flatMap(({ line, left }, index) => {
    const { isChosen, quantity } = input.lines[index];
    const units = isChosen ? toUnits(quantity, left) : null;
    return units === null ? [] : [{ line, amount: refundAmount(line, units) }];
  });
}
