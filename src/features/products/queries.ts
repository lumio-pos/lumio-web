import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import { type List, readAllPages } from "../../lib/api/all-pages.ts";
import {
  getGetItemQueryKey,
  getItem,
  getListCategoriesQueryKey,
  getListItemsQueryKey,
  getListItemsQueryOptions,
  getListRecipeVersionsQueryOptions,
  listCategories,
  listItems,
} from "../../lib/api/generated/endpoints.ts";
import type { Item } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";

export type Status = "active" | "archived";

/** Those of the address. What is left out does not filter. */
export type ProductFilters = {
  search?: string;
  categoryId?: string;
  status?: Status;
  page?: number;
};

/** One page of the products by name. The ingredients have a list of their own. */
export function productsQuery({
  search,
  categoryId,
  status,
  page = 1,
}: ProductFilters) {
  return getListItemsQueryOptions(
    {
      isIngredient: false,
      search,
      categoryId,
      isActive: status === undefined ? undefined : status === "active",
      sort: "name",
      page,
      pageSize,
    },
    { query: { staleTime: 60 * 1000, placeholderData: keepPreviousData } },
  );
}

/**
 * One item, a product or an ingredient. Null when there is none, because an
 * error goes away as soon as the query asks again. It has no age, because a
 * form starts from it.
 */
export function itemQuery(itemId: string) {
  return queryOptions({
    // Not the key of the generated query, which holds another answer.
    queryKey: [...getGetItemQueryKey(itemId), "or null"],
    queryFn: async ({ signal }) => {
      try {
        return (await getItem(itemId, { signal })).result;
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-210009")) return null;
        throw error;
      }
    },
  });
}

/** The recipe that a sale uses now. Without lines the product has none any more. */
export function currentRecipeQuery(itemId: string) {
  return getListRecipeVersionsQueryOptions(
    itemId,
    { pageSize: 1 },
    {
      query: { staleTime: 60 * 1000, select: ({ result }) => result.at(0) },
    },
  );
}

/** Every category in the order of the till, the archived ones included. */
export const categoriesQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListCategoriesQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) => listCategories(page, { signal })),
  select: ({ rows }) => rows,
  staleTime: 5 * 60 * 1000,
});

const activeProducts = {
  isIngredient: false,
  isActive: true,
  // By name, a new one could move a product to another page during the read.
  sort: "createdAt",
} as const;

/**
 * How many active products each category has, by its id. Null when there are
 * more of them than are read.
 */
export const productCountsQuery = queryOptions({
  queryKey: [...getListItemsQueryKey(activeProducts), "all"],
  queryFn: ({ signal }) =>
    readAllPages(
      (page) => listItems({ ...activeProducts, ...page }, { signal }),
      { needsAll: true },
    ),
  select: countByCategory,
  staleTime: 60 * 1000,
});

function countByCategory({ rows, isComplete }: List<Item>) {
  if (!isComplete) return null;
  const counts = new Map<string, number>();
  for (const { categoryId } of rows) {
    if (categoryId === null) continue;
    counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
  }
  return counts;
}
