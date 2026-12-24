import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createModifierGroup,
  getModifierGroup,
  updateModifierGroup,
} from "../../lib/api/generated/endpoints.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { hasSameLines } from "./ingredient-lines.ts";
import { type OptionGroupChanges, optionGroupInput } from "./inputs.ts";
import {
  type OptionGroupFields,
  toOptionGroupFields,
} from "./option-group-fields.ts";

export function useCreateOptionGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ options, ...group }: OptionGroupFields & { id: string }) =>
      createModifierGroup({
        ...group,
        isActive: true,
        options: options.map((option) => ({ ...option, isActive: true })),
      }),
    // After a failure too: the group can exist although its answer got lost.
    onSettled: () => void invalidateReads(queryClient, "/api/modifier-groups"),
  });
}

type Options = OptionGroupFields["options"];
type OptionGroupChange = {
  id: string;
  changes: OptionGroupChanges;
  /**
   * For a change of the options: every list of them that the form has read or
   * sent. The API holds one of these, unless somebody else has changed it.
   */
  knownOptions?: Options[];
};

/** The options go out as one list, and it would undo what the form missed. */
export class OptionsChangedError extends Error {}

/** Changes an option group as it is stored by now, like `useChangeProduct`. */
export function useChangeOptionGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      changes,
      knownOptions = [],
    }: OptionGroupChange) => {
      const { result: stored } = await getModifierGroup(id);
      const { options } = toOptionGroupFields(stored);
      const isKnown = knownOptions.some((known) => isSame(known, options));
      if (changes.options && !isKnown) throw new OptionsChangedError();
      return updateModifierGroup(id, optionGroupInput(stored, changes));
    },
    scope: { id: "option-groups" },
    onSettled: () => void invalidateReads(queryClient, "/api/modifier-groups"),
  });
}

function isSame(known: Options, stored: Options): boolean {
  return (
    known.length === stored.length &&
    known.every((option, index) => {
      const other = stored[index];
      return (
        // The form does not know the id of an option that it has added itself.
        (option.id === null || option.id === other.id) &&
        option.name === other.name &&
        option.priceDelta === other.priceDelta &&
        // The API sorts them, and can write an amount in another way.
        hasSameLines(option.ingredientDeltas, other.ingredientDeltas)
      );
    })
  );
}
