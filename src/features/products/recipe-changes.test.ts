import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import {
  beans,
  cup,
  ingredients,
  milk,
  palmSugar,
} from "../../testing/ingredients.ts";
import { quantity } from "../../testing/recipes.ts";
import { describeChanges } from "./recipe-changes.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });
const before = [quantity(beans, "18"), quantity(milk, "180")];

test.each([
  ["the first version", before, undefined, "Resep pertama"],
  [
    "another amount",
    [quantity(beans, "18"), quantity(milk, "150")],
    before,
    "Susu UHT full cream 180 ml jadi 150 ml",
  ],
  [
    "one more ingredient",
    [...before, quantity(cup, "1")],
    before,
    "Tambah Cup plastik 16 oz 1 pcs",
  ],
  ["one less", [quantity(beans, "18")], before, "Hapus Susu UHT full cream"],
  [
    "several at once",
    [quantity(beans, "20.5"), quantity(palmSugar, "30")],
    before,
    "Biji kopi house blend 18 g jadi 20,5 g, Tambah Gula aren cair 30 ml, Hapus Susu UHT full cream",
  ],
  ["no line any more", [], before, "Resep dihapus"],
  [
    "lines after there were none",
    before.slice(0, 1),
    [],
    "Tambah Biji kopi house blend 18 g",
  ],
  [
    "the same amounts, written in another way",
    [quantity(milk, "180.000"), quantity(beans, "18")],
    before,
    "tidak ada",
  ],
])("says what changed: %s", (_, lines, last, text) => {
  const said = describeChanges(intl, lines, last, ingredients);

  expect(said.replaceAll("\u00a0", " ")).toBe(text);
});
