import { defineMessages, type IntlShape } from "react-intl";
import type { Ingredients } from "./stock-queries.ts";

const messages = defineMessages({
  ingredient: { id: "stock.item.ingredient", defaultMessage: "Bahan baku" },
  product: { id: "stock.item.product", defaultMessage: "Produk" },
  untracked: { id: "stock.item.untracked", defaultMessage: "tidak dilacak" },
});

/** "Bahan baku · ml", without the part that nobody can tell. */
export function describeItem(
  intl: IntlShape,
  { itemId, unit }: { itemId: string; unit: string | undefined },
  ingredients: Ingredients | undefined,
): string {
  const ingredient = ingredients?.byId.get(itemId);
  const isProduct = !ingredient && ingredients?.isComplete;
  return [
    ingredient && intl.formatMessage(messages.ingredient),
    isProduct && intl.formatMessage(messages.product),
    unit,
    // Every write on it is refused.
    ingredient?.isStocked === false && intl.formatMessage(messages.untracked),
  ]
    .filter(Boolean)
    .join(" · ");
}
