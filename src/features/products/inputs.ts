import type {
  Category,
  CategoryInput,
  IngredientQuantity,
  Item,
  ItemInput,
  ModifierGroup,
  ModifierGroupInput,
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

/** An option as a form holds it. The API makes its id, and null asks for one. */
export type OptionFields = {
  id: string | null;
  name: string;
  priceDelta: number;
  /** What it does to the stock. */
  ingredientDeltas: IngredientQuantity[];
};

export type OptionGroupChanges = Partial<
  Omit<ModifierGroupInput, "options"> & { options: OptionFields[] }
>;

/**
 * The API replaces an option group with its options, and archives each option
 * that is left out. The archived ones stay out: there can be more of them than
 * a body takes. What the changes leave out of an option goes back as it is
 * stored.
 */
export function optionGroupInput(
  {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    options: storedOptions,
    ...stored
  }: ModifierGroup,
  {
    options = storedOptions.filter(({ isActive }) => isActive),
    ...changes
  }: OptionGroupChanges,
): ModifierGroupInput {
  return {
    ...stored,
    ...changes,
    options: options.map((option) => ({
      ...storedOptions.find(({ id }) => id === option.id),
      ...option,
      isActive: true,
    })),
  };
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
