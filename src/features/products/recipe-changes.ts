import { defineMessages, type IntlShape } from "react-intl";
import type {
  IngredientQuantity,
  Item,
} from "../../lib/api/generated/model/index.valibot.ts";
import { describeLine, formatQuantity, nameOf } from "./ingredient-lines.ts";

const messages = defineMessages({
  first: {
    id: "products.recipeChange.first",
    defaultMessage: "Resep pertama",
  },
  allRemoved: {
    id: "products.recipeChange.allRemoved",
    defaultMessage: "Resep dihapus",
  },
  none: { id: "products.recipeChange.none", defaultMessage: "tidak ada" },
});
const messagesWithValues = defineMessages<{
  added: { line: string };
  removed: { name: string };
  changed: { name: string; before: string; after: string };
}>({
  added: {
    id: "products.recipeChange.added",
    defaultMessage: "Tambah {line}",
  },
  removed: {
    id: "products.recipeChange.removed",
    defaultMessage: "Hapus {name}",
  },
  changed: {
    id: "products.recipeChange.changed",
    defaultMessage: "{name} {before} jadi {after}",
  },
});

/** What a version changed. `before` has the lines of the one in front of it. */
export function describeChanges(
  intl: IntlShape,
  lines: IngredientQuantity[],
  before: IngredientQuantity[] | undefined,
  ingredients: Item[],
): string {
  if (!before) return intl.formatMessage(messages.first);
  if (lines.length === 0 && before.length > 0) {
    return intl.formatMessage(messages.allRemoved);
  }
  const kept = new Set(lines.map(({ ingredientId }) => ingredientId));
  const changes = [
    ...lines.map((line) => describeLineChange(line)),
    ...before
      .filter(({ ingredientId }) => !kept.has(ingredientId))
      .map(({ ingredientId }) =>
        intl.formatMessage(messagesWithValues.removed, {
          name: nameOf(intl, findIngredient(ingredientId)),
        }),
      ),
  ];
  return (
    changes.filter(Boolean).join(", ") || intl.formatMessage(messages.none)
  );

  function findIngredient(id: string) {
    return ingredients.find((ingredient) => ingredient.id === id);
  }

  function describeLineChange(line: IngredientQuantity): string | undefined {
    const old = before?.find(
      ({ ingredientId }) => ingredientId === line.ingredientId,
    );
    if (!old) {
      return intl.formatMessage(messagesWithValues.added, {
        line: describeLine(intl, line, ingredients),
      });
    }
    const ingredient = findIngredient(line.ingredientId);
    const amounts = {
      before: formatQuantity(intl, old.quantity, ingredient),
      after: formatQuantity(intl, line.quantity, ingredient),
    };
    if (amounts.before === amounts.after) return undefined;
    return intl.formatMessage(messagesWithValues.changed, {
      name: nameOf(intl, ingredient),
      ...amounts,
    });
  }
}
