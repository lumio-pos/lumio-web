import { useId } from "react";
import {
  Label,
  TextArea as AriaTextArea,
  TextField as AriaTextField,
} from "react-aria-components";
import type { FieldProps } from "../../form/field-props.ts";
import { FieldHelp } from "../text-field/field-help.tsx";
import fieldStyles from "../text-field/text-field.module.css";
import styles from "./text-area.module.css";

/** A text of several lines. */
export function TextArea({
  label,
  description,
  error,
  isReadOnly = false,
  ...fieldProps
}: FieldProps<string>) {
  const helperId = useId();
  const helper = error ? undefined : description;
  return (
    <AriaTextField
      {...fieldProps}
      data-field={fieldProps.name}
      aria-describedby={helper ? helperId : undefined}
      className={`${fieldStyles.field} ${fieldStyles.medium}`}
      isReadOnly={isReadOnly}
      // Pale text is allowed only on a field that says it is disabled.
      render={(rootProps) => (
        <div {...rootProps} aria-disabled={isReadOnly || undefined} />
      )}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
    >
      <Label className={`lumio-text-body-m ${fieldStyles.label}`}>
        {label}
      </Label>
      <div className={`${fieldStyles.box} ${styles.box}`}>
        <AriaTextArea
          rows={3}
          className={`lumio-text-body-l ${fieldStyles.input} ${styles.input}`}
        />
        <div className={fieldStyles.border} />
      </div>
      <FieldHelp helperId={helperId} helper={helper} error={error} />
    </AriaTextField>
  );
}
