import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import { refusedTextMessage } from "../../components/form/show-refusal.ts";
import type { ErrorDetail } from "../../lib/api/generated/model/index.valibot.ts";
import { parseDecimal } from "../../lib/decimal.ts";

const messages = defineMessages({
  unreadable: {
    id: "settings.rate.unreadable",
    defaultMessage: "Tulis tarif, misalnya 10 atau 8,5.",
  },
  decimals: {
    id: "settings.rate.decimals",
    defaultMessage: "Pakai maksimal 2 angka di belakang koma.",
  },
  tooHigh: {
    id: "settings.rate.tooHigh",
    defaultMessage: "Tarif paling tinggi 10%.",
  },
});

/** Takes what a person typed, "8,5", and gives what the API takes, "8.5". */
export function rateSchema(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const parsed = parseDecimal(dataset.value, { decimals: 2 });
      if ("value" in parsed) return parsed.value;
      addIssue({
        message: intl.formatMessage(
          parsed.problem === "decimals"
            ? messages.decimals
            : messages.unreadable,
        ),
      });
      return NEVER;
    }),
    v.check((rate) => Number(rate) <= 10, intl.formatMessage(messages.tooHigh)),
  );
}

/** For `showRefusal`, in a form whose field is called "rate". */
export function toRefusedRate(intl: IntlShape, { code, field }: ErrorDetail) {
  if (field !== "pbjtRate") return undefined;
  return {
    name: "rate",
    message: intl.formatMessage(
      code === "E-140006" ? messages.tooHigh : refusedTextMessage,
    ),
  };
}
