import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListCategoriesQueryKey,
  getListItemsQueryOptions,
  listCategories,
} from "../../lib/api/generated/endpoints.ts";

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

/** Every category in the order of the till, the archived ones included. */
export const categoriesQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListCategoriesQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) => listCategories(page, { signal })),
  select: ({ rows }) => rows,
  staleTime: 5 * 60 * 1000,
});
