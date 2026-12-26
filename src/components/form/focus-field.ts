import type { AnyFormApi } from "@tanstack/react-form";
import { speak } from "../speak.ts";

/** A part of a date. React Aria gives it the second role on an iPhone. */
export const datePart = "[role=spinbutton], [role=textbox]";

/** Finds a field by the `data-field` that every field part sets to its name. */
export function focusFirstInvalidField(
  form: HTMLFormElement | null,
  formApi: AnyFormApi,
): void {
  // The state of the form and not aria-invalid, which React has not set yet.
  const { fieldMeta } = formApi.state;
  const fields = form?.querySelectorAll<HTMLElement>("[data-field]") ?? [];
  for (const field of fields) {
    const errors = fieldMeta[field.dataset.field ?? ""]?.errors ?? [];
    const [error] = errors as { message: string }[];
    if (!error) continue;
    // A select is a button and a date has parts. What stands behind the input,
    // such as the eye of a password, comes later in the page.
    const control = field.querySelector<HTMLElement>(
      `input, textarea, button, ${datePart}`,
    );
    focusField(field, control, error.message);
    return;
  }
}

/** Takes the person to the control with an error, and to its message below. */
export function focusField(
  field: Element,
  control: HTMLElement | null,
  error: string,
): void {
  // A screen reader reads the error when the focus arrives in the field. It does
  // not notice a focus that stays, nor one that leaves and comes back at once.
  if (control === document.activeElement) speak(error);
  // React writes the error of a refused request to the page in a microtask of
  // its own, which is queued already.
  queueMicrotask(() => {
    control?.focus();
    // Safari scrolls to the text in the control and leaves the error below the
    // window.
    field.scrollIntoView({ block: "nearest" });
  });
}
