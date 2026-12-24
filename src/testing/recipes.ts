import type {
  IngredientQuantity,
  Item,
  RecipeVersion,
} from "../lib/api/generated/model/index.valibot.ts";
import { beans, cup, ice, milk, palmSugar } from "./ingredients.ts";
import { milkCoffee } from "./products.ts";

// The recipe of an iced coffee as the design draws it.

export const quantity = (
  { id: ingredientId }: Item,
  amount: string,
): IngredientQuantity => ({ ingredientId, quantity: amount });

/** By the id of the ingredient, as the API gives the lines. */
export const recipe = [
  quantity(beans, "18"),
  quantity(cup, "1"),
  quantity(palmSugar, "30"),
  quantity(milk, "150"),
  quantity(ice, "120"),
];

const versionId = (versionNumber: number) =>
  `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b93${String(versionNumber).padStart(2, "0")}`;

export function recipeVersion(
  versionNumber: number,
  validFrom: string,
  lines: IngredientQuantity[],
): RecipeVersion {
  return {
    id: versionId(versionNumber),
    itemId: milkCoffee.id,
    versionNumber,
    validFrom,
    lines,
  };
}

/** The newest first, as the API lists them. */
export const versions = [
  recipeVersion(3, "2026-12-18T03:12:00.000Z", recipe),
  recipeVersion(2, "2026-12-02T01:40:00.000Z", [
    quantity(beans, "18"),
    quantity(cup, "1"),
    quantity(palmSugar, "30"),
    quantity(milk, "180"),
    quantity(ice, "120"),
  ]),
  recipeVersion(1, "2026-11-20T12:05:00.000Z", [
    quantity(beans, "18"),
    quantity(palmSugar, "30"),
    quantity(milk, "180"),
    quantity(ice, "120"),
  ]),
];

export const coffeeWithRecipe: Item = {
  ...milkCoffee,
  currentRecipeVersionId: versions[0].id,
};
