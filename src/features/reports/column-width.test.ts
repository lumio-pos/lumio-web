import { expect, test } from "vitest";
import { columnWidth } from "./column-width.ts";

test("a loss takes the room of its characters and the padding", () => {
  expect(columnWidth(128, ["-Rp\u00a02.310.000"], 32)).toBe(149);
});

test("eleven digits widen the column, whatever stands beside them", () => {
  const amounts = ["Rp\u00a05.000", "Rp\u00a098.765.432.100", "—"];

  expect(columnWidth(150, amounts)).toBe(169);
});

test("a shorter amount leaves the column as drawn", () => {
  expect(columnWidth(150, ["Rp\u00a05.000"])).toBe(150);
  expect(columnWidth(150, [])).toBe(150);
});
