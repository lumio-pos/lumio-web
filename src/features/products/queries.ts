import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from "@tanstack/react-query";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import { type List, readAllPages } from "../../lib/api/all-pages.ts";
import {
  getGetItemQueryKey,
  getGetStockLevelQueryKey,
  getItem,
  getListCategoriesQueryKey,
  getListItemsQueryKey,
  getListItemsQueryOptions,
  getListModifierGroupsQueryKey,
  getListModifierGroupsQueryOptions,
  getListRecipeVersionsQueryKey,
  getListRecipeVersionsQueryOptions,
  getStockLevel,
  listCategories,
  listItems,
  listModifierGroups,
  listRecipeVersions,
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
export function productsQuery(filters: ProductFilters) {
  return itemsQuery(false, filters);
}

/** Those of the address of the ingredients. */
export type IngredientFilters = Pick<ProductFilters, "status" | "page">;

/** One page of the ingredients by name. */
export function ingredientPageQuery(filters: IngredientFilters) {
  return itemsQuery(true, filters);
}

function itemsQuery(
  isIngredient: boolean,
  { search, categoryId, status, page = 1 }: ProductFilters,
) {
  return getListItemsQueryOptions(
    {
      isIngredient,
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

/**
 * The recipe that a sale uses now. Without lines the product has none any more,
 * and null stands for one that never had any.
 */
export function currentRecipeQuery(itemId: string) {
  return getListRecipeVersionsQueryOptions(
    itemId,
    { pageSize: 1 },
    {
      query: {
        staleTime: 60 * 1000,
        select: ({ result }) => result.at(0) ?? null,
      },
    },
  );
}

/** What an outlet has of an item, or null before its first goods came in. */
export function stockLevelQuery(outletId: string, itemId: string) {
  return queryOptions({
    // Not the key of the generated query, which holds another answer.
    queryKey: [...getGetStockLevelQueryKey(outletId, itemId), "or null"],
    queryFn: async ({ signal }) => {
      try {
        return (await getStockLevel(outletId, itemId, { signal })).result;
      } catch (error) {
        // An error would be gone for as long as the page asks again.
        if (error instanceof ApiError && error.hasCode("E-220001")) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
  });
}

const versionsPageSize = 20;

/** Every version of a recipe, the newest first. */
export function recipeVersionsQuery(itemId: string) {
  return infiniteQueryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListRecipeVersionsQueryKey(itemId), "parts"],
    queryFn: ({ pageParam: page, signal }) =>
      listRecipeVersions(
        itemId,
        { page, pageSize: versionsPageSize },
        { signal },
      ),
    initialPageParam: 1,
    getNextPageParam: ({ meta }, _, page) =>
      page * versionsPageSize < (meta.total ?? 0) ? page + 1 : undefined,
  });
}

const allIngredients = { isIngredient: true, sort: "name" } as const;

/** Every ingredient by name, the archived ones included. */
export const ingredientsQuery = queryOptions({
  queryKey: [...getListItemsQueryKey(allIngredients), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) =>
      listItems({ ...allIngredients, ...page }, { signal }),
    ),
  select: ({ rows }) => rows,
  staleTime: 5 * 60 * 1000,
});

/** Every category in the order of the till, the archived ones included. */
export const categoriesQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListCategoriesQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) => listCategories(page, { signal })),
  select: ({ rows }) => rows,
  staleTime: 5 * 60 * 1000,
});

/** Those of the address of the option groups. */
export type OptionGroupFilters = Pick<ProductFilters, "status" | "page">;

/** One page of the option groups by name. */
export function optionGroupsPageQuery({
  status,
  page = 1,
}: OptionGroupFilters) {
  return getListModifierGroupsQueryOptions(
    {
      isActive: status === undefined ? undefined : status === "active",
      sort: "name",
      page,
      pageSize,
    },
    { query: { staleTime: 60 * 1000, placeholderData: keepPreviousData } },
  );
}

/**
 * Every option group by name, the archived ones included. It has no age, like
 * the product whose groups it names.
 */
export const optionGroupsQuery = queryOptions({
  queryKey: [...getListModifierGroupsQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) =>
      listModifierGroups({ sort: "name", ...page }, { signal }),
    ),
  select: ({ rows }) => rows,
});

const activeProducts = {
  isIngredient: false,
  isActive: true,
  // By name, a new one could move a product to another page during the read.
  sort: "createdAt",
} as const;

const activeProductsQuery = {
  queryKey: [...getListItemsQueryKey(activeProducts), "all"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    readAllPages(
      (page) => listItems({ ...activeProducts, ...page }, { signal }),
      { needsAll: true },
    ),
  staleTime: 60 * 1000,
};

/**
 * How many active products each category has, by its id. Null when there are
 * more of them than are read.
 */
export const productCountsQuery = queryOptions({
  ...activeProductsQuery,
  select: (list) => countProducts(list, ({ categoryId }) => [categoryId]),
});

/** The same for each option group. */
export const optionGroupCountsQuery = queryOptions({
  ...activeProductsQuery,
  select: (list) =>
    countProducts(list, ({ modifierGroupIds }) => modifierGroupIds),
});

function countProducts(
  { rows, isComplete }: List<Item>,
  toIds: (product: Item) => (string | null)[],
) {
  if (!isComplete) return null;
  const counts = new Map<string | null, number>();
  for (const id of rows.flatMap(toIds)) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
