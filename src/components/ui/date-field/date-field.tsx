import { parseDate } from "@internationalized/date";
import { useEffect, useId, useRef } from "react";
import {
  DateField as AriaDateField,
  type DateFieldRenderProps,
  DateInput,
  DateSegment,
  type DateValue,
  Label,
} from "react-aria-components";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { FieldHelp } from "../text-field/field-help.tsx";
import fieldStyles from "../text-field/text-field.module.css";
import styles from "./date-field.module.css";

type DateFieldProps = Omit<FieldProps<string | undefined>, "autoFocus"> &
  Pick<CompactProps, "size">;

/**
 * One date such as "2026-12-20", typed in its parts. It starts with the value
 * and then keeps what is typed: the value is undefined while that is no date.
 */
export function DateField({
  label,
  name,
  value,
  onChange,
  description,
  error,
  isReadOnly = false,
  size = "medium",
}: DateFieldProps) {
  const typedIn = useRef<EventTarget>(null);
  const helperId = useId();
  const helper = error ? undefined : description;
  return (
    <AriaDateField
      data-field={name}
      defaultValue={value ? parseDate(value) : undefined}
      onKeyDown={(event) => {
        const part = event.target as Element;
        // The parts are no inputs, so Enter alone does not send the form.
        if (event.key === "Enter") part.closest("form")?.requestSubmit();
        else if (/^\d$/.test(event.key)) typedIn.current = event.target;
        // Not after a part that was full and has moved on by itself.
        else if (event.key === "/" && typedIn.current === event.target) {
          const slash = part.nextElementSibling;
          const nextPart = slash?.nextElementSibling;
          if (nextPart instanceof HTMLElement) nextPart.focus();
        }
        // Otherwise React Aria keeps Escape from the panel.
        else event.continuePropagation();
      }}
      isReadOnly={isReadOnly}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      aria-describedby={helper ? helperId : undefined}
      className={`${fieldStyles.field} ${fieldStyles[size]} ${styles.field}`}
      // Pale text is allowed only on a field that says it is disabled.
      render={(rootProps) => (
        <div {...rootProps} aria-disabled={isReadOnly || undefined} />
      )}
    >
      {({ state }) => (
        <>
          <ShownDate state={state} onChange={onChange} />
          <Label className={`lumio-text-body-m ${fieldStyles.label}`}>
            {label}
          </Label>
          <DateInput className={`lumio-text-body-l ${styles.input}`}>
            {(segment) => (
              <DateSegment segment={segment} className={styles.segment} />
            )}
          </DateInput>
          <FieldHelp helperId={helperId} helper={helper} error={error} />
        </>
      )}
    </AriaDateField>
  );
}

type ShownDateProps = Pick<DateFieldRenderProps, "state"> &
  Pick<DateFieldProps, "onChange">;

/**
 * React Aria itself keeps the date from before, and says nothing, while a part
 * is empty or the month has no such day.
 */
function ShownDate({ state: { segments, value }, onChange }: ShownDateProps) {
  const isShown = segments.every(
    ({ type, text }) =>
      (type !== "day" && type !== "month" && type !== "year") ||
      Number(text) === value?.[type],
  );
  const date = isShown && value ? toBusinessDate(value) : undefined;
  useEffect(() => onChange(date), [date, onChange]);
  return null;
}

/**
 * Somebody who types 14/12/26 means 2026, and not a year of the Romans. A year
 * like 202 is not finished.
 */
function toBusinessDate(date: DateValue): string | undefined {
  const year = date.year < 100 ? date.year + 2000 : date.year;
  return year < 2000 ? undefined : date.set({ year }).toString();
}
