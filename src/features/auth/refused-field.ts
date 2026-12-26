import type { AnyFormApi } from "@tanstack/react-form";
import type { IntlShape } from "react-intl";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { refusedFieldMessages } from "./validation.ts";

const refusedFields = {
  "E-110001": "email",
  "E-110002": "password",
  "E-110003": "businessName",
} as const;

/** Shows that the server refused a field, until the next change in the form. */
export function showRefusedField(
  form: HTMLFormElement | null,
  formApi: AnyFormApi,
  intl: IntlShape,
  code: keyof typeof refusedFields,
): void {
  const message = intl.formatMessage(refusedFieldMessages[code]);
  // onDynamic, because the next check of the schema replaces it.
  formApi.setErrorMap({
    onDynamic: { fields: { [refusedFields[code]]: [{ message }] } },
  });
  focusFirstInvalidField(form, formApi);
}
