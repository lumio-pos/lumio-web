import type {
  Category,
  Item,
  ItemImport,
  ItemImportOutcome,
  ItemImportRow,
  ItemImportRowOutcome,
} from "../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../lib/api/request.ts";
import { category, product } from "./products.ts";

type Stored = { items: Item[]; categories: Category[] };

const isSame = (one: string, other: string) =>
  one.toLowerCase() === other.toLowerCase();

/**
 * What the API answers to a call, and what it has stored after it. A row finds
 * only what was there before the call.
 */
export function importInto(
  { items, categories }: Stored,
  { isDryRun, rows }: ItemImport,
): Stored & { outcome: ItemImportOutcome } {
  const stored = new Map(items.map((item) => [item.id, item]));
  const newCategories: Category[] = [];
  const outcomes = rows.map((row): ItemImportRowOutcome => {
    const before = items.find(
      ({ isActive, barcode, name }) =>
        isActive &&
        (row.barcode
          ? barcode === row.barcode
          : barcode === null && isSame(name, row.name)),
    );
    const { categoryName } = row;
    const ofRow = [...categories, ...newCategories].find(
      ({ name }) => categoryName && isSame(name, categoryName),
    );
    const made =
      categoryName && !ofRow
        ? category("90", categoryName, {
            id: crypto.randomUUID(),
            sortOrder: 0,
          })
        : undefined;
    const after = merged(row, before, (ofRow ?? made)?.id);
    if (after.price === null) return skipped("price");
    if (ofRow?.isActive === false) return skipped("categoryName", "E-210005");
    if (made) newCategories.push(made);
    stored.set(after.id, after);
    return {
      status: !before
        ? "created"
        : JSON.stringify(before) === JSON.stringify(after)
          ? "unchanged"
          : "updated",
      // A dry run has no id for what it would make.
      itemId: isDryRun && !before ? null : after.id,
      previousPrice: before?.price ?? null,
      isBelowCost: Number(after.price) < Number(after.costAmount),
      error: null,
    };
  });
  return {
    items: [...stored.values()],
    categories: [...categories, ...newCategories],
    outcome: {
      newCategories: newCategories.map(({ name }) => name),
      rows: outcomes,
    },
  };
}

/** The answer to a row that the API leaves out because of this field. */
export function skipped(
  field: string,
  code: ErrorCode = "E-100005",
): ItemImportRowOutcome {
  return {
    status: "skipped",
    itemId: null,
    previousPrice: null,
    isBelowCost: null,
    error: { code, field, message: "The row was refused." },
  };
}

/** What the row does not say stays, and a new item gets the default. */
function merged(
  row: ItemImportRow,
  before: Item | undefined,
  categoryId: string | undefined,
): Item {
  const base =
    before ?? product("98", row.name, { id: crypto.randomUUID(), price: null });
  return {
    ...base,
    name: row.name,
    categoryId: categoryId ?? base.categoryId,
    barcode: row.barcode ?? null,
    price: row.price ?? base.price,
    costAmount: row.costAmount ?? base.costAmount,
    unit: row.unit ?? base.unit,
    isStocked: row.isStocked ?? base.isStocked,
    isTaxed: row.isTaxed ?? base.isTaxed,
    saleKind: row.saleKind ?? base.saleKind,
  };
}
