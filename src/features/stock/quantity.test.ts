import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { level, milk } from "../../testing/stock.ts";
import {
  addQuantities,
  differenceOf,
  formatCost,
  formatDifference,
  formatQuantity,
  formatUnitCost,
  isUnitCostTooLarge,
  optionalQuantitySchema,
  quantitySchema,
  stockValue,
  unitCostOf,
} from "./quantity.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

/** The value of the field for the API, or the text of the error. */
function read(
  schema: v.GenericSchema<string, string | null>,
  typed: string,
): string | null {
  const { success, output, issues } = v.safeParse(schema, typed);
  return success ? output : issues[0].message;
}

test.each([
  ["1,5", "1.5"],
  ["1.500", "1500"],
  ["1.800,25", "1800.25"],
  ["12000", "12000"],
  ["1.5", "Pakai koma untuk desimal, misalnya 1,5."],
  ["", "Isi jumlahnya."],
  ["0", "Jumlah harus lebih dari 0."],
  ["0,000", "Jumlah harus lebih dari 0."],
  ["-2", "Jumlah harus lebih dari 0."],
  ["1,2345", "Pakai maksimal 3 angka di belakang koma."],
  ["1.000.000.000", "Jumlah terlalu besar."],
  ["12 ml", "Tulis angka saja, misalnya 1.500 atau 1,5."],
])("a delivery of %j reads as %j", (typed, result) => {
  expect(read(quantitySchema(intl), typed)).toBe(result);
});

test.each([
  ["", null],
  ["0", "0"],
  ["2.000", "2000"],
  ["-2", "Jumlah tidak bisa minus."],
  ["−2", "Jumlah tidak bisa minus."],
  ["1.5", "Pakai koma untuk desimal, misalnya 1,5."],
])("a count or a limit of %j reads as %j", (typed, result) => {
  expect(read(optionalQuantitySchema(intl), typed)).toBe(result);
});

test("adds quantities without the rounding of floating point numbers", () => {
  expect(addQuantities("0.1", "0.2")).toBe("0.3");
  expect(addQuantities("4250", "-250")).toBe("4000");
  expect(addQuantities("1800", "-2000.5")).toBe("-200.5");
  expect(addQuantities("-24", "24")).toBe("0");
});

test.each([
  ["4100", "4250", "−150\u00a0g"],
  ["480", "-24", "+504\u00a0g"],
  ["0.3", "0.1", "+0,2\u00a0g"],
  ["0", "0.5", "−0,5\u00a0g"],
  ["13800", "13800", "0"],
])("%s counted where %s was on hand is %j", (counted, onHand, shown) => {
  const difference = differenceOf(counted, onHand);
  expect(formatDifference(intl, difference, "g")).toBe(shown);
});

test("writes a difference without a unit that nobody knows", () => {
  expect(formatDifference(intl, "0.5", undefined)).toBe("+0,5");
});

test("works out what quantities are worth, and minus takes away from it", () => {
  const stock = (onHand: string, averageCostAmount: string) =>
    level(milk, onHand, { averageCostAmount });

  // 4.250 g at Rp 260, 24 cups below zero at Rp 850, 0,5 ml at Rp 1, and
  // 3 at Rp 0,3333, whose sum ends in 0,9999.
  expect(
    stockValue([
      stock("4250", "260"),
      stock("-24", "850"),
      stock("0.5", "1"),
      stock("3", "0.3333"),
    ]),
  ).toBe(1_084_601);
  expect(stockValue([stock("-0.5", "1")])).toBe(-1);
});

test("rounds each line as the API does before it adds them up", () => {
  // 0,49999995 is 0,5 with the 4 decimals of a cost, and Rp 1 after that.
  const line = level(milk, "0.001", { averageCostAmount: "499.9999" });
  expect(stockValue([line])).toBe(1);
});

test("a cost that nobody knows adds nothing", () => {
  expect(stockValue([level(milk, "5")])).toBe(0);
});

test.each([
  [216_000, "12000", "18"],
  [100_000, "3", "33333.3333"],
  [200_000, "3", "66666.6667"],
  [1, "3000", "0.0003"],
  [500, "1000000", "0.0005"],
  [0, "12", "0"],
])("Rp %i for %s units costs %s each", (total, quantity, cost) => {
  expect(unitCostOf(total, quantity)).toBe(cost);
});

test("knows a unit cost that is too large for the API", () => {
  expect(isUnitCostTooLarge("999999999.9999")).toBe(false);
  expect(isUnitCostTooLarge("1000000000")).toBe(true);
});

test("writes quantities and unit costs as the back office shows them", () => {
  expect(formatQuantity(intl, "-24", "pcs")).toBe("−24\u00a0pcs");
  expect(formatQuantity(intl, "1800.5", "ml")).toBe("1.800,5\u00a0ml");
  expect(formatUnitCost(intl, "260", "g")).toBe("Rp\u00a0260 / g");
  expect(formatUnitCost(intl, "17.8571", "ml")).toBe("Rp\u00a017,86 / ml");
  expect(formatUnitCost(intl, "0.45", "g")).toBe("Rp\u00a00,45 / g");
});

test("writes a change with its sign, and its cost in whole rupiah", () => {
  const change = (quantity: string, unit: string | undefined) =>
    formatQuantity(intl, quantity, unit, { hasSign: true });
  expect(change("12000", "ml")).toBe("+12.000\u00a0ml");
  expect(change("-0.5", "g")).toBe("−0,5\u00a0g");
  expect(change("0", "pcs")).toBe("0\u00a0pcs");
  expect(change("48", undefined)).toBe("+48");
  expect(formatCost(intl, "216000")).toBe("Rp\u00a0216.000");
  // Half a rupiah goes away from zero, as the API rounds.
  expect(formatCost(intl, "-9000.5")).toBe("−Rp\u00a09.001");
  expect(formatCost(intl, "-0.4999")).toBe("Rp\u00a00");
  expect(formatCost(intl, "6500", { hasSign: true })).toBe("+Rp\u00a06.500");
});
