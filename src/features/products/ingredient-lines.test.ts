import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { beans, ice, ingredients, milk } from "../../testing/ingredients.ts";
import { quantity, recipe } from "../../testing/recipes.ts";
import {
  describeLine,
  lineSchema,
  newLine,
  sortLines,
  toFormLines,
} from "./ingredient-lines.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

/** The amount for the API, or the text of the error. */
function read(typed: string, kind?: { hasSign: boolean }) {
  const { success, output, issues } = v.safeParse(lineSchema(intl, kind), {
    ingredientId: milk.id,
    quantity: typed,
  });
  return success ? output.quantity : issues[0].message;
}

test.each([
  ["150", "150"],
  ["1.800,5", "1800.5"],
  ["0,125", "0.125"],
  ["999.999.999,999", "999999999.999"],
  ["", "Isi lebih dari 0."],
  ["0,000", "Isi lebih dari 0."],
  ["-30", "Isi lebih dari 0."],
  ["dua", "Isi lebih dari 0."],
  ["1.5", "Pakai koma untuk desimal, misalnya 1,5."],
  ["1,2345", "Pakai maksimal 3 angka di belakang koma."],
  ["1.000.000.000", "Jumlah terlalu besar."],
])("a recipe with %j of an ingredient reads as %j", (typed, result) => {
  expect(read(typed)).toBe(result);
});

test.each([
  ["50", "50"],
  ["+50", "50"],
  ["-30", "-30"],
  ["-0,5", "-0.5"],
  ["", "Isi angka, misalnya 50 atau −30."],
  ["-0", "Isi angka, misalnya 50 atau −30."],
  ["-1.000.000.000", "Jumlah terlalu besar."],
])("an option with %j of an ingredient reads as %j", (typed, result) => {
  expect(read(typed, { hasSign: true })).toBe(result);
});

test("asks for the ingredient of a new line", () => {
  const { issues } = v.safeParse(lineSchema(intl), {
    ...newLine,
    quantity: "5",
  });

  expect(issues).toMatchObject([
    { message: "Pilih bahan.", path: [{ key: "ingredientId" }] },
  ]);
});

test("puts the lines in the order of the names, and what it does not know first", () => {
  const unknown = { ...quantity(beans, "2"), ingredientId: "unknown" };

  const lines = sortLines([...recipe, unknown], ingredients);

  expect(lines.map((line) => describeLine(intl, line, ingredients))).toEqual([
    "Bahan tidak dikenal 2",
    "Biji kopi house blend 18\u00a0g",
    "Cup plastik 16 oz 1\u00a0pcs",
    "Es batu 120\u00a0g",
    "Gula aren cair 30\u00a0ml",
    "Susu UHT full cream 150\u00a0ml",
  ]);
});

test("shows stored amounts the way a person types them", () => {
  const lines = [quantity(milk, "1800.500"), quantity(ice, "-30")];

  expect(toFormLines(intl, lines)).toEqual([
    { ingredientId: milk.id, quantity: "1.800,5" },
    { ingredientId: ice.id, quantity: "−30" },
  ]);
  expect(toFormLines(intl, lines, { hasSign: true })).toMatchObject([
    { quantity: "+1.800,5" },
    { quantity: "−30" },
  ]);
});
