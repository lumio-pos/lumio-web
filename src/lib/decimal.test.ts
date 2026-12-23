import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import { formatDecimal, parseDecimal } from "./decimal.ts";

test.each([
  ["1,5", { value: "1.5" }],
  ["1.500", { value: "1500" }],
  ["1.800,5", { value: "1800.5" }],
  ["1800,5", { value: "1800.5" }],
  ["12.345.678", { value: "12345678" }],
  [" 007 ", { value: "7" }],
  ["0,250", { value: "0.25" }],
  [",5", { value: "0.5" }],
  ["5,", { value: "5" }],
  ["0", { value: "0" }],
  ["1,2500", { value: "1.25" }],
  ["1.5", { problem: "dot" }],
  ["1.50", { problem: "dot" }],
  ["1.5000", { problem: "dot" }],
  ["0.500", { problem: "dot" }],
  ["1500.250", { problem: "dot" }],
  ["1,500.5", { problem: "dot" }],
  ["1,2345", { problem: "decimals" }],
  ["  ", { problem: "empty" }],
  [",", { problem: "malformed" }],
  ["1,5,5", { problem: "malformed" }],
  ["-5", { problem: "malformed" }],
  ["5 ml", { problem: "malformed" }],
])("a quantity of %j", (text, result) => {
  expect(parseDecimal(text, { decimals: 3, hasThousands: true })).toEqual(
    result,
  );
});

test.each([
  ["+50", { value: "50" }],
  ["50", { value: "50" }],
  ["-30", { value: "-30" }],
  [" - 1.800,5 ", { value: "-1800.5" }],
  ["−30", { value: "-30" }],
  ["-0,000", { value: "0" }],
  ["-1.5", { problem: "dot" }],
  ["-", { problem: "empty" }],
  ["+-5", { problem: "malformed" }],
  ["5-", { problem: "malformed" }],
])("a change of %j", (text, result) => {
  expect(
    parseDecimal(text, { decimals: 3, hasThousands: true, hasSign: true }),
  ).toEqual(result);
});

test.each([
  ["7,5", { value: "7.5" }],
  ["7.5", { value: "7.5" }],
  ["10", { value: "10" }],
  ["10.000", { value: "10" }],
  ["7,125", { problem: "decimals" }],
  ["", { problem: "empty" }],
])("a percentage of %j", (text, result) => {
  expect(parseDecimal(text, { decimals: 2 })).toEqual(result);
});

test.each([
  ["1800.5", "1.800,5"],
  ["12000.000", "12.000"],
  ["0.25", "0,25"],
  ["-24", "-24"],
  ["-0.5", "-0,5"],
  ["123456789012345678.1234", "123.456.789.012.345.678,1234"],
])("writes %s as %s", (decimal, text) => {
  const intl = createIntl({ locale: "id" });

  expect(formatDecimal(intl, decimal)).toBe(text);
});

test.each([
  ["1800.5", "+1.800,5"],
  ["-30", "-30"],
  ["0.000", "0"],
])("writes the change %s as %s", (decimal, text) => {
  const intl = createIntl({ locale: "id" });

  expect(formatDecimal(intl, decimal, { hasSign: true })).toBe(text);
});
