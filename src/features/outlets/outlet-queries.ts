import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListLegalEntitiesQueryKey,
  listLegalEntities,
} from "../../lib/api/generated/endpoints.ts";

/** The legal entities of the business, by name. */
export const legalEntitiesQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListLegalEntitiesQueryKey(), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) => listLegalEntities(page, { signal })),
  select: ({ rows }) => rows,
  staleTime: 5 * 60 * 1000,
});
