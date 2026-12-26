import { useLayoutEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";
import { minusSign } from "../../../lib/format.ts";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { TextField } from "../text-field/text-field.tsx";

/** More the API does not take, in either direction. */
const maxAmount = 10_000_000_000_000;

type Digits = { digits: string; isNegative: boolean };
/** The fraction is a comma and up to two digits, shown and never counted. */
type Shown = Digits & { fraction: string };
type Typed = Shown & {
  digitsBehindCaret: number;
  /** Null unless the caret is in the fraction. */
  fractionBehindCaret: number | null;
  isForwardDelete: boolean;
};

function onlyDigits(text: string) {
  return text.replaceAll(/\D/g, "");
}

function toAmount({ digits, isNegative }: Digits): number | null {
  if (digits === "") return null;
  // Not with a minus in front, which makes a -0 out of 0.
  return isNegative ? 0 - Number(digits) : Number(digits);
}

function toShown(amount: number | null): Shown {
  if (amount === null) {
    return { digits: "", isNegative: false, fraction: "" };
  }
  const digits = String(Math.abs(amount));
  return { digits, isNegative: amount < 0, fraction: "" };
}

type MoneyFieldProps = FieldProps<number | null> &
  CompactProps & {
    /** False when the label says it, as in "Besar potongan (Rp)". */
    hasCurrency?: boolean;
    /** For what comes on top of a price or goes off it: "+Rp 6.000", "−Rp 500". */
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
  const { digits, isNegative, fraction } =
    typed && toAmount(typed) === value ? typed : toShown(value);

  // The browser puts the caret at the end whenever the text is replaced. Its
  // place is the one with the same digits behind it.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || !typed) return;
    // In front of a dot, or Backspace would take the same dot away for ever.
    // The Delete key comes from the other side.
    const dot = typed.isForwardDelete ? "" : "\\.?";
    const place =
      typed.fractionBehindCaret === null
        ? input.value.search(
            new RegExp(
              `${dot}(\\d\\.?){${typed.digitsBehindCaret}}(?=,\\d*$|$)`,
            ),
          )
        : input.value.length - typed.fractionBehindCaret;
    input.setSelectionRange(place, place);
  }, [typed]);

  function handleChange(text: string) {
    // The field hands over the text alone.
    const caret = inputRef.current?.selectionStart ?? text.length;
    const comma = text.lastIndexOf(",");
    const head = onlyDigits(text.slice(0, comma));
    const cents = onlyDigits(text.slice(comma + 1));
    // A comma typed behind the whole amount starts a fraction. With a third
    // digit it was a thousands separator.
    const isFraction =
      comma >= 0 &&
      cents.length <= 2 &&
      (fraction !== "" || (head !== "" && Number(head) === Number(digits)));
    const end = isFraction ? comma : text.length;
    const typedText = text.slice(0, Math.min(caret, end));
    const before = onlyDigits(
      // The fraction of a pasted "22.000,00". In one that was there before, a
      // third digit counts with the two others.
      fraction ? typedText : typedText.replace(/,\d{0,2}$/, ""),
    ).replace(/^0+(?=\d)/, "");
    // What is left of a fraction without its comma is no whole rupiah.
    const isCommaGone = fraction !== "" && comma < 0;
    const behind = isCommaGone ? "" : onlyDigits(text.slice(caret, end));
    const entered = before + behind;
    // A larger amount from outside can still be made smaller.
    const isTooLarge =
      Number(entered) > maxAmount && Number(entered) > Number(digits);
    // People type the short minus, and the field writes the long one.
    const hasMinus = hasSign && /[-−]/.test(text);
    const next = isTooLarge
      ? { digits, isNegative, fraction }
      : {
          digits: entered,
          // One of two signs is the old one. The other was typed in its place.
          isNegative: hasMinus && !(isNegative && text.includes("+")),
          fraction: isFraction && entered ? `,${cents}` : "",
        };
    const isInFraction = next.fraction !== "" && comma >= 0 && caret > comma;
    setTyped({
      ...next,
      digitsBehindCaret: behind.length,
      fractionBehindCaret: isInFraction
        ? onlyDigits(text.slice(caret)).length
        : null,
      isForwardDelete: isForwardDelete.current,
    });
    onChange(toAmount(next));
  }

  const plus = hasSign && digits ? "+" : "";
  const sign = isNegative ? minusSign : plus;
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
      value={sign + amount + fraction}
      onChange={handleChange}
      onKeyDown={({ key }) => {
        isForwardDelete.current = key === "Delete";
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}
