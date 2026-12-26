import { defineMessage, type IntlShape } from "react-intl";
import { minusSign } from "./format.ts";

type ParsedDecimal =
  /** As the API takes it, such as "1800.5". */
  | { value: string }
  /** "dot": a dot that groups no thousands, so nobody can tell what it means. */
  | { problem: "empty" | "malformed" | "dot" | "decimals" };

type DecimalRules = {
  /** The most digits behind the comma. */
  decimals: number;
  /** For quantities. Without it, as for a percentage, a dot is a comma. */
  hasThousands?: boolean;
  /** For what is added or taken away, such as "+50" and "−30". */
  hasSign?: boolean;
};

/** The error for the problem "dot". */
export const dotMessage = defineMessage({
  id: "app.decimal.dot",
  defaultMessage: "Pakai koma untuk desimal, misalnya 1,5.",
});

/** Reads a decimal that a person typed, such as "1.800,5". */
export function parseDecimal(
  text: string,
  { decimals, hasThousands = false, hasSign = false }: DecimalRules,
): ParsedDecimal {
  // People type the short minus, and the app writes the long one.
  const [sign] = (hasSign && /^\s*[-−+]/.exec(text)) || [""];
  const unsigned = text.slice(sign.length).trim();
  const typed = hasThousands ? unsigned : unsigned.replace(".", ",");
  if (typed === "") return { problem: "empty" };
  if (!/^[\d.]*(,[\d.]*)?$/.test(typed) || !/\d/.test(typed)) {
    return { problem: "malformed" };
  }
  const [whole, fraction = ""] = typed.split(",");
  // "0.500" is no five hundred, so a group never starts with a zero.
  const isGrouped = /^(\d*|[1-9]\d{0,2}(\.\d{3})+)$/.test(whole);
  if (!isGrouped || fraction.includes(".")) return { problem: "dot" };
  const digits = fraction.replace(/0+$/, "");
  if (digits.length > decimals) return { problem: "decimals" };
  const units = whole.replaceAll(".", "").replace(/^0+(?=\d)/, "") || "0";
  const value = digits === "" ? units : `${units}.${digits}`;
  const isBelowZero = /[-−]/.test(sign) && value !== "0";
  return { value: isBelowZero ? `-${value}` : value };
}

/**
 * "1.800,5" for "1800.5", the way the API writes a decimal, and "−30" for "-30".
 * With `hasSign` it is "+1.800,5".
 */
export function formatDecimal(
  intl: IntlShape,
  decimal: string,
  { hasSign = false }: Pick<DecimalRules, "hasSign"> = {},
): string {
  // As text, because a number of JavaScript changes the last of many digits.
  const [whole, fraction = ""] = decimal.split(".");
  const plus = hasSign && /[1-9]/.test(decimal) ? "+" : "";
  const sign = whole.startsWith("-") ? minusSign : plus;
  const units = intl.formatNumber(BigInt(whole.replace("-", "")));
  const digits = fraction.replace(/0+$/, "");
  return `${sign}${units}${digits && `,${digits}`}`;
}
