import type { AnyFormApi } from "@tanstack/react-form";
import { defineMessage } from "react-intl";
import type { ErrorDetail } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { focusFirstInvalidField } from "./focus-field.ts";

/** For a text that the API refuses with `E-100005`, such as a name. */
export const refusedTextMessage = defineMessage({
  id: "app.form.refusedText",
  defaultMessage: "Tulisan ini tidak bisa dipakai. Tulis ulang.",
});

/**
 * Shows on the fields what the server refused, until the next change in the
 * form or the next submit, and moves the focus to the first of them. False when
 * nothing landed on a field, so that the form says it in a banner.
 */
export function showRefusal(
  form: HTMLFormElement | null,
  formApi: AnyFormApi,
  error: unknown,
  toField: (
    detail: ErrorDetail,
  ) => { name: string; message: string } | undefined,
): boolean {
  if (!form || !(error instanceof ApiError)) return false;
  const names = new Set(
    [...form.querySelectorAll<HTMLElement>("[data-field]")].map(
      ({ dataset }) => dataset.field,
    ),
  );
  const fields: Record<string, { message: string }[]> = {};
  for (const detail of error.errors) {
    const refused = toField(detail);
    // On a field that is not in the form, nobody would see it.
    if (!refused || !names.has(refused.name)) continue;
    fields[refused.name] ??= [{ message: refused.message }];
  }
  if (Object.keys(fields).length === 0) return false;
  for (const [name, onDynamic] of Object.entries(fields)) {
    // Not setErrorMap, which leaves out a field that nobody has touched and that
    // has no form.Field. onDynamic, because the next check of the schema
    // replaces it.
    formApi.setFieldMeta(name, (meta) => ({
      ...meta,
      errorMap: { ...meta?.errorMap, onDynamic },
      errorSourceMap: { ...meta?.errorSourceMap, onDynamic: "form" },
    }));
  }
  // TanStack Form sends nothing while a field has an error. The cause can be
  // gone without a change here, such as a barcode that another product had.
  form.addEventListener(
    "submit",
    () => formApi.setErrorMap({ onDynamic: { fields: {} } }),
    { once: true },
  );
  focusFirstInvalidField(form, formApi);
  return true;
}
