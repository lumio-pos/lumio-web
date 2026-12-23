import { useLayoutEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { TextField } from "../text-field/text-field.tsx";

/** As many as a number holds without rounding. */
const maxDigits = 15;

type Typed = {
  digits: string;
  digitsBehindCaret: number;
  isForwardDelete: boolean;
};

const toAmount = (digits: string) => (digits === "" ? null : Number(digits));

type MoneyFieldProps = FieldProps<number | null> &
  CompactProps & {
    /** False when the label says it, as in "Besar potongan (Rp)". */
    hasCurrency?: boolean;
    /** What the column of a small field is about, such as "Rp 0". */
    placeholder?: string;
  };

/** Whole rupiah, grouped while typing. An empty field is null and never 0. */
export function MoneyField({
  value,
  onChange,
  hasCurrency = true,
  ...fieldProps
}: MoneyFieldProps) {
  const intl = useIntl();
  const inputRef = useRef<HTMLInputElement>(null);
  const isForwardDelete = useRef(false);
  // A new object at every input event: when only a dot is gone the digits are
  // the same, and nothing else would bring the dot back.
  const [typed, setTyped] = useState<Typed>();
  // While somebody types, the zeros in front stay: without the 2 of 20.000 the
  // field shows 0.000, and a 3 in its place makes 30.000 and not 3.
  const digits =
    typed && toAmount(typed.digits) === value
      ? typed.digits
      : String(value ?? "");

  // The browser puts the caret at the end whenever the text is replaced. Its
  // place is the one with the same digits behind it.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || !typed) return;
    // In front of a dot, or Backspace would take the same dot away for ever.
    // The Delete key comes from the other side.
    const dot = typed.isForwardDelete ? "" : "\\.?";
    const place = input.value.search(
      new RegExp(`${dot}(\\d\\.?){${typed.digitsBehindCaret}}$`),
    );
    input.setSelectionRange(place, place);
  }, [typed]);

  function handleChange(text: string) {
    // The field hands over the text alone.
    const caret = inputRef.current?.selectionStart ?? text.length;
    const before = text
      .slice(0, caret)
      // The fraction of a pasted "22.000,00".
      .replace(/,\d{0,2}$/, "")
      .replaceAll(/\D/g, "")
      .replace(/^0+(?=\d)/, "");
    const behind = text.slice(caret).replaceAll(/\D/g, "");
    const newDigits =
      before.length + behind.length > maxDigits ? digits : before + behind;
    setTyped({
      digits: newDigits,
      digitsBehindCaret: behind.length,
      isForwardDelete: isForwardDelete.current,
    });
    onChange(toAmount(newDigits));
  }

  return (
    <TextField
      {...fieldProps}
      ref={inputRef}
      inputMode="numeric"
      autoComplete="off"
      value={
        digits &&
        `${hasCurrency ? "Rp\u00a0" : ""}${intl.formatNumber(Number(digits), {
          minimumIntegerDigits: digits.length,
        })}`
      }
      onChange={handleChange}
      onKeyDown={({ key }) => {
        isForwardDelete.current = key === "Delete";
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}
