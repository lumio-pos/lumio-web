import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";

const messages = defineMessages({
  nameEmpty: {
    id: "outlets.legalEntityInput.nameEmpty",
    defaultMessage: "Tulis nama badan usaha.",
  },
  nameTooLong: {
    id: "outlets.legalEntityInput.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 200 karakter.",
  },
});

/** Turns the input into what the API takes. */
export function legalEntitySchema(intl: IntlShape) {
  return v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(200, intl.formatMessage(messages.nameTooLong)),
    ),
  });
}
