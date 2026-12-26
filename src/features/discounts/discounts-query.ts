import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListDiscountsQueryKey,
  listDiscounts,
} from "../../lib/api/generated/endpoints.ts";

/** Every discount of the business by name, those that are off included. */
export const discountsQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListDiscountsQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) =>
      listDiscounts({ ...page, sort: "name" }, { signal }),
    ),
  select: ({ rows }) => rows,
  staleTime: 60_000,
});
