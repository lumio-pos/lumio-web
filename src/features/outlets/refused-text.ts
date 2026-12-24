import type { IntlShape } from "react-intl";
import { refusedTextMessage } from "../../components/form/show-refusal.ts";
import type { ErrorDetail } from "../../lib/api/generated/model/index.valibot.ts";

/** For `showRefusal`: the API can refuse the text in these fields. */
export function refusedText(intl: IntlShape, ...names: string[]) {
  return ({ code, field }: ErrorDetail) =>
    code === "E-100005" && names.includes(field)
      ? { name: field, message: intl.formatMessage(refusedTextMessage) }
      : undefined;
}
