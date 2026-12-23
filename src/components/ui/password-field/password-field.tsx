import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { useLayoutEffect, useState } from "react";
import { Button } from "react-aria-components";
import { defineMessages, useIntl } from "react-intl";
import { TextField, type TextFieldProps } from "../text-field/text-field.tsx";
import styles from "./password-field.module.css";

type EyeValues = { passwordName: string };

const messages = defineMessages<{ show: EyeValues; hide: EyeValues }>({
  show: {
    id: "ui.passwordField.show",
    defaultMessage: "Tampilkan {passwordName}",
  },
  hide: {
    id: "ui.passwordField.hide",
    defaultMessage: "Sembunyikan {passwordName}",
  },
});

type PasswordFieldProps = Omit<
  TextFieldProps,
  "type" | "isPasswordShown" | "trailing"
> & {
  /** Names the password in the label of the eye, for example "kata sandi baru". */
  passwordName: string;
};

export function PasswordField({
  passwordName,
  isReadOnly = false,
  ...fieldProps
}: PasswordFieldProps) {
  const intl = useIntl();
  const [isShown, setIsShown] = useState(false);

  // The form is being sent. A browser must not store the password as plain
  // text, and the field stays hidden when it opens again.
  if (isReadOnly && isShown) setIsShown(false);

  // Chrome, seen up to version 153, moves the caret to the start in the layout
  // after a change of the type. Reading the size runs that layout first.
  useLayoutEffect(() => {
    const input = document.activeElement;
    if (!(input instanceof HTMLInputElement)) return;
    const { selectionStart, selectionEnd, selectionDirection } = input;
    // Null for an email field.
    if (selectionStart === null) return;
    input.getBoundingClientRect();
    input.setSelectionRange(
      selectionStart,
      selectionEnd,
      selectionDirection ?? undefined,
    );
  }, [isShown]);

  const EyeStateIcon = isShown ? EyeSlashIcon : EyeIcon;

  return (
    <TextField
      {...fieldProps}
      type="password"
      isPasswordShown={isShown}
      isReadOnly={isReadOnly}
      trailing={
        <Button
          className={styles.eye}
          aria-label={intl.formatMessage(
            isShown ? messages.hide : messages.show,
            { passwordName },
          )}
          isDisabled={isReadOnly}
          preventFocusOnPress
          onPress={() => setIsShown(!isShown)}
        >
          <EyeStateIcon aria-hidden className={styles.icon} />
        </Button>
      }
    />
  );
}
