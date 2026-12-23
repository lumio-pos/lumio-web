import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import { refusedTextMessage } from "../../components/form/show-refusal.ts";
import type {
  ErrorDetail,
  Tender,
} from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  missing: {
    id: "settings.tenderName.missing",
    defaultMessage: "Tulis nama metode bayar.",
  },
  tooLong: {
    id: "settings.tenderName.tooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 40 karakter.",
  },
  taken: {
    id: "settings.tenderName.taken",
    defaultMessage:
      "Nama ini sudah dipakai metode lain. Huruf besar dan kecil dianggap sama. Pakai nama lain.",
  },
});
const takenByMessage = defineMessage<{ name: string }>({
  id: "settings.tenderName.takenBy",
  defaultMessage:
    "Nama ini sudah dipakai metode {name}. Huruf besar dan kecil dianggap sama. Pakai nama lain.",
});

export function tenderNameSchema(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(intl.formatMessage(messages.missing)),
    v.maxCodePoints(40, intl.formatMessage(messages.tooLong)),
  );
}

/**
 * What the API has against the name, for `showRefusal`. The list tells which
 * method has the name, the ones that are off included.
 */
export function toRefusedName(
  intl: IntlShape,
  { code, field }: ErrorDetail,
  { name, tenders = [] }: { name: string; tenders: Tender[] | undefined },
) {
  if (field !== "name") return undefined;
  if (code !== "E-140001") {
    return { name: field, message: intl.formatMessage(refusedTextMessage) };
  }
  const other = tenders.find(
    (tender) => tender.name.toLowerCase() === name.toLowerCase(),
  );
  const message = other
    ? intl.formatMessage(takenByMessage, { name: other.name })
    : intl.formatMessage(messages.taken);
  return { name: field, message };
}
