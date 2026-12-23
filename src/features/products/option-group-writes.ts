import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createModifierGroup,
  getModifierGroup,
  updateModifierGroup,
} from "../../lib/api/generated/endpoints.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { type OptionGroupChanges, optionGroupInput } from "./inputs.ts";
import type { OptionGroupFields } from "./option-group-fields.ts";

export function useCreateOptionGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ options, ...group }: OptionGroupFields & { id: string }) =>
      createModifierGroup({
        ...group,
        isActive: true,
        options: options.map((option) => ({
          ...option,
          isActive: true,
          ingredientDeltas: [],
        })),
      }),
    // After a failure too: the group can exist although its answer got lost.
    onSettled: () => void invalidateReads(queryClient, "/api/modifier-groups"),
  });
}

type OptionGroupChange = { id: string; changes: OptionGroupChanges };

/** Changes an option group as it is stored by now, like `useChangeProduct`. */
export function useChangeOptionGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, changes }: OptionGroupChange) => {
      const { result: stored } = await getModifierGroup(id);
      return updateModifierGroup(id, optionGroupInput(stored, changes));
    },
    scope: { id: "option-groups" },
    onSettled: () => void invalidateReads(queryClient, "/api/modifier-groups"),
  });
}
