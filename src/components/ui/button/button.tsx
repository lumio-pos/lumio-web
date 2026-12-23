import { CircleNotchIcon } from "@phosphor-icons/react";
import { type ReactNode, type Ref, useState } from "react";
import { Button as RacButton, VisuallyHidden } from "react-aria-components";
import { defineMessages, useIntl } from "react-intl";
import styles from "./button.module.css";

const messages = defineMessages({
  pending: { id: "ui.button.pending", defaultMessage: "Memuat" },
});

export type ButtonProps = {
  /** Danger only for what cannot be undone. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "medium" | "small";
  isFullWidth?: boolean;
  icon?: ReactNode;
  /** Shows the icon alone. The label stays as the spoken name. */
  isIconOnly?: boolean;
  isPending?: boolean;
  isDisabled?: boolean;
  /** The id of a text that tells buttons with the same label apart. */
  "aria-describedby"?: string;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
} & (
  | { type?: "button"; onPress?: () => void }
  // A press runs before the submit. One that turns pending on would cancel the
  // submit, so the form does its work in onSubmit.
  | { type: "submit"; onPress?: undefined }
);

export function Button({
  variant = "primary",
  size = "medium",
  isFullWidth = false,
  icon,
  isIconOnly = false,
  isPending = false,
  isDisabled,
  "aria-describedby": describedBy,
  type,
  onPress,
  children,
  ref,
}: ButtonProps) {
  const intl = useIntl();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <>
      <RacButton
        ref={ref}
        type={type}
        isPending={isPending}
        isDisabled={isDisabled}
        aria-describedby={describedBy}
        onPress={onPress}
        onFocusChange={setIsFocused}
        className={`lumio-text-label ${styles.button} ${styles[variant]} ${styles[size]} ${isFullWidth ? styles.fullWidth : ""} ${isIconOnly ? styles.iconOnly : ""}`}
      >
        {isPending ? (
          <span className={`${styles.icon} ${styles.spinner}`}>
            <CircleNotchIcon
              role="img"
              aria-label={intl.formatMessage(messages.pending)}
            />
          </span>
        ) : (
          icon && (
            <span className={styles.icon} aria-hidden>
              {icon}
            </span>
          )
        )}
        {isIconOnly ? (
          <VisuallyHidden>{children}</VisuallyHidden>
        ) : (
          <span>{children}</span>
        )}
      </RacButton>
      {type === "submit" && (
        <>
          {/* React Aria announces pending only while the button has the focus.
              After Enter in a field the focus is still in that field. */}
          <VisuallyHidden role="status">
            {isPending && !isFocused && intl.formatMessage(messages.pending)}
          </VisuallyHidden>
          {/* React Aria turns a pending submit button into a plain one. A form
              with one field and no submit button still submits on Enter, and a
              disabled submit button is what stops the browser from doing that. */}
          {isPending && <button type="submit" disabled hidden />}
        </>
      )}
    </>
  );
}
