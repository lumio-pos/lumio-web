import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useEffectEvent, useState } from "react";
import {
  Button,
  Input,
  SearchField as AriaSearchField,
} from "react-aria-components";
import { defineMessages, useIntl } from "react-intl";
import styles from "./search-field.module.css";

const messages = defineMessages({
  clear: { id: "ui.searchField.clear", defaultMessage: "Hapus pencarian" },
});

/** The API and the address take no more. */
const maxLength = 120;
const typingPause = 300;

type SearchFieldProps = {
  /** Read by screen readers, and shown while the field is empty. */
  label: string;
  /** What the list is searched for. A change of it replaces the typed text. */
  value: string;
  /** Without spaces at the ends, and only when the person stops typing. */
  onChange: (text: string) => void;
};

/** As wide as the element around it. */
export function SearchField({ label, value, onChange }: SearchFieldProps) {
  const intl = useIntl();
  const [text, setText] = useState(value);
  const [sent, setSent] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    // The answer to what was sent must not take away a space at the end or
    // what was typed since.
    if (value !== sent) {
      setSent(value);
      setText(value);
    }
  }

  const send = (typed: string) => {
    const search = typed.trim();
    if (search === sent) return;
    setSent(search);
    onChange(search);
  };
  const sendTyped = useEffectEvent(() => send(text));
  useEffect(() => {
    const timer = setTimeout(sendTyped, typingPause);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <AriaSearchField
      aria-label={label}
      value={text}
      onChange={setText}
      onSubmit={send}
      onClear={() => send("")}
      maxLength={maxLength}
      className={styles.field}
    >
      <MagnifyingGlassIcon aria-hidden className={styles.icon} />
      <Input
        placeholder={label}
        className={`lumio-text-body-l ${styles.input}`}
      />
      <div className={styles.border} />
      {/* Escape does the same, so Tab passes the button by. */}
      {text && (
        <Button
          aria-label={intl.formatMessage(messages.clear)}
          className={styles.clear}
        >
          <XIcon aria-hidden className={styles.clearIcon} />
        </Button>
      )}
    </AriaSearchField>
  );
}
