import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type { StockLevel } from "../../lib/api/generated/model/index.valibot.ts";
import { dotMessage, formatDecimal, parseDecimal } from "../../lib/decimal.ts";
import { formatRupiah } from "../../lib/format.ts";

const messages = defineMessages({
  empty: { id: "stock.quantity.empty", defaultMessage: "Isi jumlahnya." },
  notPositive: {
    id: "stock.quantity.notPositive",
    defaultMessage: "Jumlah harus lebih dari 0.",
  },
  negative: {
    id: "stock.quantity.negative",
    defaultMessage: "Jumlah tidak bisa minus.",
  },
  malformed: {
    id: "stock.quantity.malformed",
    defaultMessage: "Tulis angka saja, misalnya 1.500 atau 1,5.",
  },
  decimals: {
    id: "stock.quantity.decimals",
    defaultMessage: "Pakai maksimal 3 angka di belakang koma.",
  },
  tooLarge: {
    id: "stock.quantity.tooLarge",
    defaultMessage: "Jumlah terlalu besar.",
  },
  refused: {
    id: "stock.quantity.refused",
    defaultMessage: "Jumlah ini tidak bisa dicatat. Periksa lagi angkanya.",
  },
});

// A quantity has 3 decimals and a cost 4. They are added and multiplied as
// whole numbers of their smallest part, because the numbers of JavaScript round
// them.
const quantityDecimals = 3;
const costDecimals = 4;
const maxQuantityDigits = 9;
/** 999.999.999,9999 for one unit, the most that the API takes. */
const maxUnitCost = 9_999_999_999_999n;

/** "1800.5" as 1800500 thousandths. */
function toParts(decimal: string, decimals: number): bigint {
  const [whole, fraction = ""] = decimal.split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

/** "1800.5" for 1800500 thousandths, with no trailing zero. */
function toDecimal(parts: bigint, decimals: number): string {
  const digits = String(parts < 0n ? -parts : parts).padStart(
    decimals + 1,
    "0",
  );
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  const sign = parts < 0n ? "-" : "";
  return `${sign}${digits.slice(0, -decimals)}${fraction && `.${fraction}`}`;
}

/** Half a part goes away from zero, as the API rounds. */
function divide(dividend: bigint, divisor: bigint): bigint {
  const half = divisor / 2n;
  return dividend < 0n
    ? -((half - dividend) / divisor)
    : (dividend + half) / divisor;
}

/** What is on hand after a change, both as the API writes them. */
export function addQuantities(quantity: string, change: string): string {
  const parts = (decimal: string) => toParts(decimal, quantityDecimals);
  return toDecimal(parts(quantity) + parts(change), quantityDecimals);
}

/** By how much a counted quantity differs from what is on hand. */
export function differenceOf(counted: string, onHand: string): string {
  return toDecimal(
    toParts(counted, quantityDecimals) - toParts(onHand, quantityDecimals),
    quantityDecimals,
  );
}

/**
 * What quantities are worth, in rupiah. An unknown cost counts as 0. Each line
 * is rounded to the decimals of a cost first, or the sum could differ from the
 * one that the API gives.
 */
export function stockValue(
  levels: Pick<StockLevel, "onHand" | "unitCostAmount">[],
): number {
  const parts = levels.reduce(
    (sum, { onHand, unitCostAmount }) =>
      sum +
      divide(
        toParts(onHand, quantityDecimals) *
          toParts(unitCostAmount ?? "0", costDecimals),
        10n ** BigInt(quantityDecimals),
      ),
    0n,
  );
  return Number(divide(parts, 10n ** BigInt(costDecimals)));
}

/** The cost of one unit out of a total in rupiah, as the API takes it. */
export function unitCostOf(total: number, quantity: string): string {
  // The decimals of the quantity go up too, or the division would drop them.
  const parts = divide(
    BigInt(total) * 10n ** BigInt(costDecimals + quantityDecimals),
    toParts(quantity, quantityDecimals),
  );
  return toDecimal(parts, costDecimals);
}

export function isUnitCostTooLarge(cost: string): boolean {
  return toParts(cost, costDecimals) > maxUnitCost;
}

/**
 * "4.250 g", or "+4.250 g" with its sign. The number alone when nobody knows
 * the unit.
 */
export function formatQuantity(
  intl: IntlShape,
  quantity: string,
  unit: string | undefined,
  { hasSign = false }: { hasSign?: boolean } = {},
): string {
  const digits = formatDecimal(intl, quantity, { hasSign });
  return unit === undefined ? digits : `${digits}\u00a0${unit}`;
}

/** "−150 g" and "+4 pcs", but "0" when a count found what was on hand. */
export function formatDifference(
  intl: IntlShape,
  difference: string,
  unit: string | undefined,
): string {
  return Number(difference) === 0
    ? "0"
    : formatQuantity(intl, difference, unit, { hasSign: true });
}

/**
 * "−Rp 9.000" for "-9000.25", which is a cost of the API. With `hasSign` it is
 * "+Rp 6.500" above zero.
 */
export function formatCost(
  intl: IntlShape,
  cost: string,
  options?: { hasSign?: boolean },
): string {
  const rupiah = divide(
    toParts(cost, costDecimals),
    10n ** BigInt(costDecimals),
  );
  return formatRupiah(intl, Number(rupiah), options);
}

/** "Rp 17,86 / ml": the cost of one unit, with two decimals at most. */
export function formatUnitCost(
  intl: IntlShape,
  cost: string,
  unit: string,
): string {
  const cents = divide(toParts(cost, costDecimals), 100n);
  return `Rp\u00a0${formatDecimal(intl, toDecimal(cents, 2))} / ${unit}`;
}

type Problem =
  "empty" | "negative" | "malformed" | "dot" | "decimals" | "tooLarge";

function readQuantity(text: string): { value: string } | { problem: Problem } {
  // parseDecimal knows no sign, and a number below zero gets a hint of its own.
  if (/^\s*[-−]/.test(text)) return { problem: "negative" };
  const parsed = parseDecimal(text, {
    decimals: quantityDecimals,
    hasThousands: true,
  });
  const isTooLarge =
    "value" in parsed && parsed.value.split(".")[0].length > maxQuantityDigits;
  return isTooLarge ? { problem: "tooLarge" } : parsed;
}

/** What a field holds, or nothing while it is empty or wrong. */
export function parseQuantity(text: string): string | undefined {
  const read = readQuantity(text);
  return "value" in read ? read.value : undefined;
}

function problemText(intl: IntlShape, problem: Problem): string {
  return intl.formatMessage(problem === "dot" ? dotMessage : messages[problem]);
}

/** For a quantity that the API refuses although this page took it. */
export function quantityRefused(intl: IntlShape): string {
  return intl.formatMessage(messages.refused);
}

/** A quantity that has to be there and above zero. */
export function quantitySchema(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const read = readQuantity(dataset.value);
      if ("value" in read && toParts(read.value, quantityDecimals) > 0n) {
        return read.value;
      }
      const isTooSmall = "value" in read || read.problem === "negative";
      addIssue({
        message: isTooSmall
          ? intl.formatMessage(messages.notPositive)
          : problemText(intl, read.problem),
      });
      return NEVER;
    }),
  );
}

/** A quantity from zero up, or null for an empty field. */
export function optionalQuantitySchema(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const read = readQuantity(dataset.value);
      if ("value" in read) return read.value;
      if (read.problem === "empty") return null;
      addIssue({ message: problemText(intl, read.problem) });
      return NEVER;
    }),
  );
}
