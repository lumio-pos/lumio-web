import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getCategory,
  listItems,
  updateCategory,
} from "../../lib/api/generated/endpoints.ts";
import type { CategoryInput } from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";
import { categoryInput } from "./inputs.ts";

/** The API archives no category with active products, nor tells how many. */
export class CategoryInUseError extends ApiError {
  /** Undefined when nobody could tell. */
  readonly activeProducts: number | undefined;

  constructor(
    { status, errors }: ApiError,
    activeProducts: number | undefined,
  ) {
    super(status, errors);
    this.activeProducts = activeProducts;
  }
}

type CategoryChange = { id: string; changes: Partial<CategoryInput> };

/** Changes a category as it is stored by now, like `useChangeProduct`. */
export function useChangeCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, changes }: CategoryChange) => {
      const { result: stored } = await getCategory(id);
      try {
        return await updateCategory(id, categoryInput(stored, changes));
      } catch (error) {
        const isInUse = error instanceof ApiError && error.hasCode("E-210005");
        if (!isInUse) throw error;
        const filter = { categoryId: id, isActive: true, pageSize: 1 };
        // Without a number the text says "active products".
        const found = await listItems(filter).catch(() => undefined);
        throw new CategoryInUseError(error, found?.meta.total);
      }
    },
    scope: { id: "categories" },
    onSettled: () => void invalidateReads(queryClient, "/api/categories"),
  });
}
