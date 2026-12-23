import {
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import { Input } from "react-aria-components";
import styles from "./code-field.module.css";

const CODE_LENGTH = 6;

type CodeFieldProps = {
  label: string;
  value: string;
  /** Gets digits only, at most six. */
  onChange: (value: string) => void;
  isInvalid?: boolean;
  /** Keeps the look and the focus, for the time the code is being sent. */
  isReadOnly?: boolean;
  autoFocus?: boolean;
  /** Off for a secret that the browser must not remember. */
  autoComplete?: "one-time-code" | "off";
  "aria-describedby"?: string;
  ref?: Ref<HTMLInputElement>;
};

// NFKC turns the full-width digits of an East Asian keyboard into plain ones.
function toDigits(text: string) {
  return text.normalize("NFKC").replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export function CodeField({
  label,
  value,
  onChange,
  isInvalid = false,
  isReadOnly = false,
  autoFocus,
  autoComplete = "one-time-code",
  "aria-describedby": describedBy,
  ref,
}: CodeFieldProps) {
  const focusedInput = useRef<HTMLInputElement>(null);
  // The start and end of the selection, null without the focus.
  const [selection, setSelection] = useState<[number, number] | null>(null);
  // The raw text while a keyboard composes. A clean-up would break that off.
  const [draft, setDraft] = useState<string | null>(null);

  function select(start: number, end: number) {
    // A password manager can fill the field while the focus is elsewhere.
    const input = focusedInput.current;
    if (!input) return;
    // A full code has no room for another digit, so a caret selects the digit
    // after it and the next key replaces that one. After the last digit there is
    // none, and the next key changes nothing.
    const isCaretBeforeDigit =
      start === end &&
      start < CODE_LENGTH &&
      input.value.length === CODE_LENGTH;
    const to = isCaretBeforeDigit ? start + 1 : end;
    if (input.selectionStart !== start || input.selectionEnd !== to) {
      input.setSelectionRange(start, to);
    }
    setSelection([start, to]);
  }

  // Enter sends the code while the focus stays here, so a refused code does not
  // always come with a new focus.
  useEffect(() => {
    const input = focusedInput.current;
    if (isInvalid && input) {
      input.select();
      setSelection([0, input.value.length]);
    }
  }, [isInvalid]);

  function update(
    input: HTMLInputElement,
    typed: string | null,
    isComposing: boolean,
  ) {
    const typedDigits = toDigits(typed ?? "");
    // A whole code, pasted or suggested by a phone keyboard, takes the place of
    // what is there.
    const isWholeCode = typedDigits.length === CODE_LENGTH;
    const digits = isWholeCode ? typedDigits : toDigits(input.value);
    const caret = isWholeCode
      ? CODE_LENGTH
      : toDigits(input.value.slice(0, input.selectionStart ?? 0)).length;
    setDraft(isComposing ? input.value : null);

    // A letter must not delete the digits that were selected.
    if (typed && !typedDigits) {
      if (!isComposing) {
        input.value = value;
        select(...(selection ?? [value.length, value.length]));
      }
      return;
    }
    if (isComposing) {
      setSelection([caret, caret]);
    } else {
      if (input.value !== digits) input.value = digits;
      select(caret, caret);
    }
    if (digits !== value) onChange(digits);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!selection || value.length < CODE_LENGTH) return;
    const [selectionStart, end] = selection;
    // A caret behind the last digit marks that digit.
    const start = Math.min(selectionStart, CODE_LENGTH - 1);
    // The browser would only put the caret in front of the marked digit, which
    // marks the same digit again.
    if (
      event.key === "ArrowLeft" &&
      !(event.altKey || event.ctrlKey || event.metaKey) &&
      start > 0 &&
      end - start === 1
    ) {
      event.preventDefault();
      const newEnd = event.shiftKey ? end : start;
      event.currentTarget.setSelectionRange(
        start - 1,
        newEnd,
        event.shiftKey ? "backward" : "forward",
      );
      setSelection([start - 1, newEnd]);
    }
  }

  function handleMouseDown(event: MouseEvent<HTMLInputElement>) {
    // Another button opens the menu, which can copy what is selected.
    if (event.button !== 0) return;
    // The browser would put the caret where the transparent text is, and Safari
    // does that after the click.
    event.preventDefault();
    const input = event.currentTarget;
    input.focus();
    const { left, width } = input.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * CODE_LENGTH);
    if (index < value.length) select(index, index + 1);
    else select(value.length, value.length);
  }

  // The page can clear the code while the selection is still the old one.
  const start = Math.min(selection?.[0] ?? 0, value.length);
  const end = Math.min(selection?.[1] ?? 0, value.length);
  const isSelectionShown = selection !== null && !isReadOnly;
  const isRefusedCodeSelected =
    isSelectionShown &&
    isInvalid &&
    start === 0 &&
    end === value.length &&
    end > 0;

  function isActive(index: number) {
    if (!isSelectionShown || isRefusedCodeSelected) return false;
    return start === end
      ? index === Math.min(start, CODE_LENGTH - 1)
      : index >= start && index < end;
  }

  return (
    <div
      className={styles.field}
      data-focus-ring={isRefusedCodeSelected || undefined}
    >
      <div className={styles.cells} aria-hidden>
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <div
            key={index}
            className={`lumio-text-headline ${styles.cell}`}
            data-active={isActive(index) || undefined}
            data-invalid={isInvalid || undefined}
          >
            {isActive(index) && index === start && start === end && (
              <span
                className={`${styles.caret} ${value[index] ? styles.beforeDigit : ""}`}
              />
            )}
            {value[index]}
          </div>
        ))}
      </div>
      <Input
        ref={ref}
        className={`lumio-text-body-l ${styles.input}`}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={isInvalid || undefined}
        inputMode="numeric"
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        readOnly={isReadOnly}
        value={draft ?? value}
        onChange={(event) => {
          const { nativeEvent } = event;
          update(
            event.currentTarget,
            nativeEvent instanceof InputEvent ? nativeEvent.data : null,
            draft !== null,
          );
        }}
        onCompositionStart={() => setDraft(value)}
        onCompositionEnd={(event) =>
          update(event.currentTarget, event.data, false)
        }
        onKeyDown={handleKeyDown}
        onKeyUp={(event) => {
          // After Tab, Safari selects all digits once the focus event is over,
          // and the next digit would replace them.
          if (event.key === "Tab" && !isInvalid) {
            select(value.length, value.length);
          }
        }}
        onMouseDown={handleMouseDown}
        onSelect={(event) => {
          if (draft !== null) return;
          const { selectionStart, selectionEnd } = event.currentTarget;
          select(selectionStart ?? 0, selectionEnd ?? 0);
        }}
        onFocus={(event) => {
          focusedInput.current = event.currentTarget;
          select(isInvalid ? 0 : value.length, value.length);
        }}
        onBlur={() => {
          focusedInput.current = null;
          setSelection(null);
        }}
      />
    </div>
  );
}
