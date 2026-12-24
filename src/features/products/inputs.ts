import type {
  Category,
  CategoryInput,
  Item,
  ItemInput,
} from "../../lib/api/generated/model/index.valibot.ts";

/**
 * The body of a change. The API replaces the whole item and takes what is left
 * out for empty, so everything else goes back as it is stored: also what no
 * page shows, and a field that a newer API adds.
 */
export function itemInput(
  {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    currentRecipeVersionId: _recipe,
    photo: _photo,
    ...stored
  }: Item,
  changes: Partial<ItemInput>,
): ItemInput {
  return { ...stored, ...changes };
}

/** The API replaces a category as it does an item. */
export function categoryInput(
  {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...stored
  }: Category,
  changes: Partial<CategoryInput>,
): CategoryInput {
  return { ...stored, ...changes };
}

/**
 * What the person changed in a form. The rest stays out of a write, because
 * somebody else can have changed it since the form was opened. What a failed
 * try has sent goes out again, because it can be stored although no answer
 * came.
 */
export function changedFields<Fields extends object>(
  before: Record<keyof Fields, unknown>,
  after: Fields,
  sentBefore: object = {},
): Partial<Fields> {
  const changes = Object.entries(after).filter(
    ([name, value]) =>
      name in sentBefore ||
      // Also for the lists of ids, whose order counts.
      JSON.stringify(value) !== JSON.stringify(before[name as keyof Fields]),
  );
  return Object.fromEntries(changes) as Partial<Fields>;
}
