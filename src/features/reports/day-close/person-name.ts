import { defineMessage, type IntlShape } from "react-intl";
import type { StaffRef } from "../../../lib/api/generated/model/index.valibot.ts";

const noNameMessage = defineMessage({
  id: "reports.person.noName",
  defaultMessage: "Tanpa nama",
});

/** A till can name somebody whom the server does not know. */
export function personName(intl: IntlShape, { name }: StaffRef): string {
  return name ?? intl.formatMessage(noNameMessage);
}
