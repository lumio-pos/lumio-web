import { WarningCircleIcon } from "@phosphor-icons/react";
import { type ReactNode, type Ref, useId } from "react";
import {
  FieldError,
  Input,
  Label,
  TextField as AriaTextField,
} from "react-aria-components";
import styles from "./text-field.module.css";

export type TextFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  name?: string;
  type?: "text" | "email" | "password";
  /** Shows a password as plain text. */
  isPasswordShown?: boolean;
  placeholder?: string;
  /** The error takes its place. */
  description?: string;
  error?: string;
  /** Looks disabled but keeps the focus, for the time a form is being sent. */
  isReadOnly?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
  "aria-describedby"?: string;
  /** Sits against the right edge of the box, at its full height. */
  trailing?: ReactNode;
  ref?: Ref<HTMLInputElement>;
};

export function TextField({
  label,
  type = "text",
  isPasswordShown = false,
  placeholder,
  description,
  error,
  isReadOnly = false,
  "aria-describedby": describedBy,
  trailing,
  ref,
  ...fieldProps
}: TextFieldProps) {
  const helperId = useId();
  const helper = error ? undefined : description;

  // Spell checkers may send the text to a server, so a password that is shown
  // as plain text must not reach them either.
  const literalTextProps =
    type === "text"
      ? undefined
      : { spellCheck: "false", autoCapitalize: "none", autoCorrect: "off" };

  return (
    <AriaTextField
      {...fieldProps}
      {...literalTextProps}
      // The description slot of React Aria misses a helper text that comes or
      // goes after the first render.
      aria-describedby={
        [helper && helperId, describedBy].filter(Boolean).join(" ") || undefined
      }
      className={styles.field}
      type={isPasswordShown ? "text" : type}
      isReadOnly={isReadOnly}
      // Pale text is allowed only on a field that says it is disabled.
      render={(rootProps) => (
        <div {...rootProps} aria-disabled={isReadOnly || undefined} />
      )}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
    >
      <Label className={`lumio-text-body-m ${styles.label}`}>{label}</Label>
      <div className={styles.box}>
        <Input
          ref={ref}
          className={`lumio-text-body-l ${styles.input}`}
          placeholder={placeholder}
        />
        {trailing}
        <div className={styles.border} />
      </div>
      {helper && (
        <div id={helperId} className={`lumio-text-body-m ${styles.helper}`}>
          {helper}
        </div>
      )}
      <FieldError className={`lumio-text-body-m ${styles.error}`}>
        <WarningCircleIcon aria-hidden className={styles.errorIcon} />
        <span className={styles.errorText}>{error}</span>
      </FieldError>
    </AriaTextField>
  );
}
