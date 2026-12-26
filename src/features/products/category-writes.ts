import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  createCategory,
  getCategory,
  listCategories,
  listItems,
  updateCategory,
} from "../../lib/api/generated/endpoints.ts";
import type {
  CategoryCreate,
  CategoryInput,
} from "../../lib/api/generated/model/index.valibot.ts";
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

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (category: CategoryCreate) => createCategory(category),
    // After a failure too: the category can exist although its answer got lost.
    onSettled: () => void invalidateReads(queryClient, "/api/categories"),
  });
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

/**
 * Puts the categories in another order. The API has no route for a whole order,
 * so each category that gets another place is changed by itself. The next try
 * finishes what one that failed has left.
 */
export function useReorderCategories() {
  const queryClient = useQueryClient();
  const wanted = useRef<string[]>(undefined);
  const { mutate, isPending, variables, error } = useMutation({
    mutationFn: async (ids: string[]) => {
      // Quick presses wait here for the first one, and the last one holds all.
      if (ids !== wanted.current) return;
      const { rows } = await readAllPages((page) => listCategories(page));
      const stored = new Map(rows.map((category) => [category.id, category]));
      // Behind them stands what somebody else has added since.
      const order = new Set([...ids, ...stored.keys()]);
      for (const [sortOrder, id] of [...order].entries()) {
        const category = stored.get(id);
        if (category && category.sortOrder !== sortOrder) {
          await updateCategory(id, categoryInput(category, { sortOrder }));
        }
      }
    },
    scope: { id: "categories" },
    // Waits for the list, or it would show the order of before for a moment.
    onSettled: (_data, _error, ids) =>
      ids === wanted.current
        ? invalidateReads(queryClient, "/api/categories")
        : undefined,
  });
  return {
    reorder: (ids: string[]) => {
      wanted.current = ids;
      mutate(ids);
    },
    /** What the person wants, until the list has it. */
    order: isPending ? variables : [],
    error,
  };
}
