import { defineMessage, type IntlShape } from "react-intl";
import type { Category } from "../../lib/api/generated/model/index.valibot.ts";

/** For a product without a category. */
export const noCategoryMessage = defineMessage({
  id: "products.category.none",
  defaultMessage: "Tanpa kategori",
});
const archivedMessage = defineMessage<{ name: string }>({
  id: "products.category.archived",
  defaultMessage: "{name} (diarsipkan)",
});

/** The options of a select that offers archived categories beside the others. */
export function toCategoryOptions(intl: IntlShape, categories: Category[]) {
  return categories.map(({ id, name, isActive }) => ({
    id,
    name: isActive ? name : intl.formatMessage(archivedMessage, { name }),
  }));
}

export const categoriesFailedMessage = defineMessage({
  id: "products.categories.failed",
  defaultMessage: "Daftar kategori belum bisa dibuka",
});
