import { defineMessage, type IntlShape } from "react-intl";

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
};

/** The error for the problem "dot". */
export const dotMessage = defineMessage({
  id: "app.decimal.dot",
  defaultMessage: "Pakai koma untuk desimal, misalnya 1,5.",
});

/** Reads a decimal that a person typed, such as "1.800,5". */
export function parseDecimal(
  text: string,
  { decimals, hasThousands = false }: DecimalRules,
): ParsedDecimal {
  const typed = hasThousands ? text.trim() : text.trim().replace(".", ",");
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
  return { value: digits === "" ? units : `${units}.${digits}` };
}

/** "1.800,5" for "1800.5", the way the API writes a decimal. */
export function formatDecimal(intl: IntlShape, decimal: string): string {
  // As text, because a number of JavaScript changes the last of many digits.
  const [whole, fraction = ""] = decimal.split(".");
  const sign = whole.startsWith("-") ? "-" : "";
  const units = intl.formatNumber(BigInt(whole.replace("-", "")));
  const digits = fraction.replace(/0+$/, "");
  return `${sign}${units}${digits && `,${digits}`}`;
}
