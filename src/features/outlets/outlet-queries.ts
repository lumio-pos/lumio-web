import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListDevicesQueryKey,
  getListLegalEntitiesQueryKey,
  listDevices,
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

/** The tablets that can still sell for an outlet, by name. */
export function tabletsInUseQuery(outletId: string) {
  return queryOptions({
    queryKey: [...getListDevicesQueryKey({ outletId }), "all"],
    queryFn: ({ signal }) =>
      readAllPages((page) => listDevices({ ...page, outletId }, { signal })),
    select: ({ rows }) => rows.filter(({ state }) => state !== "revoked"),
    // Somebody revokes one and tries again, and must not see it once more.
    gcTime: 0,
  });
}
