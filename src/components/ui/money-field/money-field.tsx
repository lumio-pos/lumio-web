import { useLayoutEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { TextField } from "../text-field/text-field.tsx";

/** As many as a number holds without rounding. */
const maxDigits = 15;

type Digits = { digits: string; isNegative: boolean };
type Typed = Digits & {
  digitsBehindCaret: number;
  isForwardDelete: boolean;
};

function toAmount({ digits, isNegative }: Digits): number | null {
  if (digits === "") return null;
  // Not with a minus in front, which makes a -0 out of 0.
  return isNegative ? 0 - Number(digits) : Number(digits);
}

function toDigits(amount: number | null): Digits {
  if (amount === null) return { digits: "", isNegative: false };
  return { digits: String(Math.abs(amount)), isNegative: amount < 0 };
}

type MoneyFieldProps = FieldProps<number | null> &
  CompactProps & {
    /** False when the label says it, as in "Besar potongan (Rp)". */
    hasCurrency?: boolean;
    /** For what comes on top of a price or goes off it: "+Rp 6.000", "-Rp 500". */
    hasSign?: boolean;
    /** What the column of a small field is about, such as "Rp 0". */
    placeholder?: string;
  };

/** Whole rupiah, grouped while typing. An empty field is null and never 0. */
export function MoneyField({
  value,
  onChange,
  hasCurrency = true,
  hasSign = false,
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
  const { digits, isNegative } =
    typed && toAmount(typed) === value ? typed : toDigits(value);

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
    // The long minus comes from texts that somebody copies.
    const hasMinus = hasSign && /[-−]/.test(text);
    const next = {
      digits:
        before.length + behind.length > maxDigits ? digits : before + behind,
      // One of two signs is the old one. The other was typed in its place.
      isNegative: hasMinus && !(isNegative && text.includes("+")),
    };
    setTyped({
      ...next,
      digitsBehindCaret: behind.length,
      isForwardDelete: isForwardDelete.current,
    });
    onChange(toAmount(next));
  }

  const plus = hasSign && digits ? "+" : "";
  const sign = isNegative ? "-" : plus;
  const amount =
    digits &&
    `${hasCurrency ? "Rp\u00a0" : ""}${intl.formatNumber(Number(digits), {
      minimumIntegerDigits: digits.length,
    })}`;
  return (
    <TextField
      {...fieldProps}
      ref={inputRef}
      // The number pad of an iPhone has no minus.
      inputMode={hasSign ? undefined : "numeric"}
      autoComplete="off"
      value={sign + amount}
      onChange={handleChange}
      onKeyDown={({ key }) => {
        isForwardDelete.current = key === "Delete";
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}
