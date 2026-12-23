import type { AnyFormApi } from "@tanstack/react-form";
import styles from "./focus-field.module.css";

// In the page from the start, because a screen reader stays silent about a live
// region that arrives together with its message.
const spokenError = document.createElement("div");
spokenError.setAttribute("role", "status");
// React Aria hides everything beside an open drawer or dialog from screen
// readers, except what says that it is in the top layer.
spokenError.dataset.reactAriaTopLayer = "true";
spokenError.className = styles.spokenError;
document.body.append(spokenError);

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
    // A select is a button. What stands behind the input, such as the eye of a
    // password, comes later in the page.
    const control = field.querySelector<HTMLElement>("input, button");
    // A screen reader reads the error when the focus arrives in the field. It
    // does not notice a focus that stays, nor one that leaves and comes back
    // at once.
    if (control === document.activeElement) speak(error.message);
    // React writes the error of a refused request to the page in a microtask of
    // its own, which is queued already.
    else queueMicrotask(() => control?.focus());
    return;
  }
}

function speak(message: string) {
  // An image with a name, as React Aria does it, so that the visible error
  // stays the only text on the page with these words.
  const error = document.createElement("div");
  error.setAttribute("role", "img");
  error.setAttribute("aria-label", message);
  spokenError.replaceChildren(error);
  // Long enough to be read, and gone before anyone comes across it later.
  setTimeout(() => error.remove(), 7000);
}
