import { queryOptions } from "@tanstack/react-query";
import {
  getListItemsQueryKey,
  listItems,
} from "../../lib/api/generated/endpoints.ts";
import type { Item } from "../../lib/api/generated/model/index.valibot.ts";

export type OfferItem = Pick<Item, "id" | "name" | "isActive">;

const searchSize = 50;

/** The first products that an offer can be for and that fit the text. */
export function offerItemSearchQuery(text: string) {
  const params = {
    search: text || undefined,
    isActive: true,
    isIngredient: false,
    sort: "name",
    pageSize: searchSize,
  };
  return queryOptions({
    // Not the key of a list, which holds another answer.
    queryKey: [...getListItemsQueryKey(params), "for an offer"],
    queryFn: async ({ signal }) => {
      const { result } = await listItems(params, { signal });
      return {
        // The API has no filter for it, and refuses an offer for a service.
        items: result.filter(({ saleKind }) => saleKind === "goods"),
        /** How many fit, with those that cannot be in an offer. */
        count: result.length,
        isCut: result.length === searchSize,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
}

const namesPageSize = 200;

/**
 * The items with these ids, the archived ones included. The API cannot be asked
 * for some ids, so the catalogue is read until all of them are found.
 */
export function offerItemsQuery(ids: string[]) {
  return queryOptions({
    queryKey: [...getListItemsQueryKey(), "of an offer", ids],
    queryFn: async ({ signal }): Promise<OfferItem[]> => {
      const found: OfferItem[] = [];
      for (let page = 1; ; page += 1) {
        const { result, meta } = await listItems(
          { sort: "name", page, pageSize: namesPageSize },
          { signal },
        );
        found.push(...result.filter(({ id }) => ids.includes(id)));
        const isLast = page * namesPageSize >= (meta.total ?? 0);
        if (isLast || found.length >= ids.length) return found;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}
