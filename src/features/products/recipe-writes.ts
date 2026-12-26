import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { createRecipeVersion } from "../../lib/api/generated/endpoints.ts";
import type {
  IngredientQuantity,
  RecipeVersion,
  RecipeVersionCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";
import { hasSameLines } from "./ingredient-lines.ts";
import { currentRecipeQuery, recipeVersionsQuery } from "./queries.ts";

/** Stores the lines of a recipe. That is always a new version of it. */
export function useCreateRecipeVersion(itemId: string) {
  const queryClient = useQueryClient();
  // Of a try that may have been stored, although no answer said so.
  const openTry = useRef<RecipeVersionCreate>(undefined);
  const { mutateAsync, isPending } = useMutation({
    mutationFn: (version: RecipeVersionCreate) =>
      createRecipeVersion(itemId, version),
    onSuccess: ({ result }) => {
      queryClient.setQueryData(
        currentRecipeQuery(itemId).queryKey,
        (last) => last && { ...last, result: [result] },
      );
      // The history says which version is used before it is read again.
      queryClient.setQueryData(recipeVersionsQuery(itemId).queryKey, (last) => {
        if (!last) return last;
        const [newest, ...older] = last.pages;
        // A repeat gives one that can be there already, below a newer one.
        if (newest.result.some(({ id }) => id === result.id)) return last;
        const page = { ...newest, result: [result, ...newest.result] };
        return { ...last, pages: [page, ...older] };
      });
    },
    onSettled: () => void invalidateReads(queryClient, "/api/items"),
  });

  async function createVersion(
    lines: IngredientQuantity[],
  ): Promise<RecipeVersion> {
    // The API knows a repeat by its id and stores it only once. Other lines
    // need another id.
    const isRepeat = hasSameLines(lines, openTry.current?.lines ?? []);
    const version =
      openTry.current && isRepeat
        ? openTry.current
        : { id: crypto.randomUUID(), lines };
    openTry.current = version;
    try {
      const { result } = await mutateAsync(version);
      openTry.current = undefined;
      return result;
    } catch (error) {
      if (error instanceof ApiError && !error.isWithoutClearAnswer) {
        openTry.current = undefined;
      }
      throw error;
    }
  }

  return {
    createVersion,
    isPending,
    hasOpenTry: () => openTry.current !== undefined,
  };
}
