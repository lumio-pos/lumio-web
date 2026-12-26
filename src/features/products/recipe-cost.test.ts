import { expect, test } from "vitest";
import { lineCost, toRupiah } from "./recipe-cost.ts";

test.each([
  ["18", "260", 4_680],
  ["1.5", "0.3333", 0],
  ["0.125", "4", 1],
  // 14,5, and with the numbers of JavaScript a little less.
  ["0.145", "100", 15],
])("%s of an ingredient at Rp %s costs Rp %i", (quantity, cost, rupiah) => {
  expect(toRupiah(lineCost(quantity, cost))).toBe(rupiah);
});

test("rounds a sum only once", () => {
  const line = lineCost("1", "0.4");

  expect(toRupiah(line)).toBe(0);
  expect(toRupiah(line + line + line)).toBe(1);
});
