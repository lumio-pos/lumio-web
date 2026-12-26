import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { rateSchema } from "./rate.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

function read(typed: string) {
  const { success, output, issues } = v.safeParse(rateSchema(intl), typed);
  return success ? output : issues[0].message;
}

test.each([
  ["10", "10"],
  ["8,5", "8.5"],
  ["8.5", "8.5"],
  [" 8,50 ", "8.5"],
  ["0", "0"],
  ["0,25", "0.25"],
  ["010", "10"],
  ["10,00", "10"],
])("%j is %s percent", (typed, rate) => {
  expect(read(typed)).toBe(rate);
});

test.each([
  ["", "Tulis tarif, misalnya 10 atau 8,5."],
  ["lima", "Tulis tarif, misalnya 10 atau 8,5."],
  ["5%", "Tulis tarif, misalnya 10 atau 8,5."],
  ["-5", "Tulis tarif, misalnya 10 atau 8,5."],
  ["8.5.1", "Tulis tarif, misalnya 10 atau 8,5."],
  ["8,125", "Pakai maksimal 2 angka di belakang koma."],
  ["10,01", "Tarif paling tinggi 10%."],
  ["100", "Tarif paling tinggi 10%."],
])("refuses %j", (typed, message) => {
  expect(read(typed)).toBe(message);
});
