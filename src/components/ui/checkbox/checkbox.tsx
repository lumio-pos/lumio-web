import { CheckIcon } from "@phosphor-icons/react";
import { useId } from "react";
import { CheckboxButton, CheckboxField } from "react-aria-components";
import type { FieldProps } from "../../form/field-props.ts";
import { FieldHelp } from "../text-field/field-help.tsx";
import styles from "./checkbox.module.css";

export function Checkbox({
  label,
  name,
  value,
  onChange,
  description,
  error,
  autoFocus,
  isReadOnly = false,
}: FieldProps<boolean>) {
  const helperId = useId();
  const helper = error ? undefined : description;

  return (
    <CheckboxField
      data-field={name}
      isSelected={value}
      onChange={onChange}
      autoFocus={autoFocus}
      isReadOnly={isReadOnly}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      aria-describedby={helper ? helperId : undefined}
      className={styles.field}
      // Pale text is allowed only on a field that says it is disabled.
      render={(rootProps) => (
        <div {...rootProps} aria-disabled={isReadOnly || undefined} />
      )}
    >
      <CheckboxButton className={`lumio-text-body-m ${styles.button}`}>
        <span className={styles.box}>
          {value && <CheckIcon aria-hidden className={styles.check} />}
        </span>
        <span className={styles.label}>{label}</span>
      </CheckboxButton>
      <div className={styles.help}>
        {helper && (
          <div
            id={helperId}
            className={`lumio-text-caption ${styles.description}`}
          >
            {helper}
          </div>
        )}
        <FieldHelp error={error} />
      </div>
    </CheckboxField>
  );
}
