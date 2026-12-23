import type { Item } from "../lib/api/generated/model/index.valibot.ts";
import { product } from "./products.ts";
import { beans, caramel, cup, ice, milk, palmSugar } from "./stock.ts";

// The ingredients as the design draws them.
export { beans, caramel, cup, ice, milk, palmSugar };

export function ingredient(
  end: string,
  name: string,
  unit: string,
  changes: Partial<Item> = {},
): Item {
  return product(end, name, {
    unit,
    price: null,
    isIngredient: true,
    isStocked: true,
    ...changes,
  });
}

export const matchaPowder = ingredient("36", "Bubuk matcha", "g", {
  isActive: false,
});
/** By name, as the API lists them. */
export const ingredients = [
  beans,
  matchaPowder,
  cup,
  ice,
  palmSugar,
  caramel,
  milk,
];
