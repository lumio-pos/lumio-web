import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";

const messages = defineMessages({
  noteTooLong: {
    id: "stock.note.tooLong",
    defaultMessage: "Catatan terlalu panjang. Pakai maksimal 500 karakter.",
  },
});

/** A text that can stay empty. The API takes null for it. */
export function optionalText(maxLength: number, tooLong: string) {
  return v.pipe(
    v.string(),
    v.trim(),
    v.maxCodePoints(maxLength, tooLong),
    v.transform((text) => text || null),
  );
}

export function noteSchema(intl: IntlShape) {
  return optionalText(500, intl.formatMessage(messages.noteTooLong));
}
