import {
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { ComboBoxOption } from "../../components/ui/combo-box/combo-box.tsx";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import { type List, readAllPages } from "../../lib/api/all-pages.ts";
import {
  getGetStockCountQueryKey,
  getGetStockLevelQueryKey,
  getListItemsQueryKey,
  getListStockAlertsQueryKey,
  getListStockCountsQueryKey,
  getListStockLevelsQueryKey,
  getListStockLevelsQueryOptions,
  getListStockMovementsQueryKey,
  getStockCount,
  getStockLevel,
  listItems,
  listStockAlerts,
  listStockCounts,
  listStockLevels,
  listStockMovements,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Item,
  ListStockCountsParams,
  ListStockMovementsParams,
  StockCount,
  StockLevel,
  StockMovement,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";

/** Those of the address. What is left out does not filter. */
export type LevelFilters = {
  search?: string;
  /** "low" covers what is below zero too. */
  status?: "low" | "negative";
  page?: number;
};

/** One page of the stock of an outlet, by name. */
export function levelsQuery(
  outletId: string,
  { search, status, page = 1 }: LevelFilters,
) {
  const [address] = getListStockLevelsQueryKey(outletId);
  return getListStockLevelsQueryOptions(
    outletId,
    { search, status, page, pageSize, sort: "itemName" },
    {
      query: {
        staleTime: 60 * 1000,
        // Never the rows of another outlet under the name of this one.
        placeholderData: (last, lastQuery) =>
          lastQuery?.queryKey[0] === address ? last : undefined,
      },
    },
  );
}

/** The stock of one item. Null when the outlet never had any of it. */
export function levelQuery(outletId: string, itemId: string) {
  return queryOptions({
    // Not the key of the plain answer, which is another one.
    queryKey: [...getGetStockLevelQueryKey(outletId, itemId), "or null"],
    queryFn: async ({ signal }): Promise<StockLevel | null> => {
      try {
        const { result } = await getStockLevel(outletId, itemId, { signal });
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-220001")) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
  });
}

/** All of the stock of an outlet, up to 1,000 items or `maxPages` of 200. */
export function allLevelsQuery(outletId: string, maxPages = 5) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListStockLevelsQueryKey(outletId), "all", maxPages],
    queryFn: ({ signal }) =>
      readAllPages(
        (page) =>
          listStockLevels(outletId, { ...page, sort: "itemName" }, { signal }),
        { maxPages },
      ),
    staleTime: 60 * 1000,
  });
}

export const toLevelsByItem = ({ rows }: List<StockLevel>) =>
  new Map(rows.map((level) => [level.itemId, level]));

/** Those of the address. What is left out does not filter. */
export type HistoryFilters = {
  itemId?: string;
  type?: StockMovement["type"];
  from?: string;
  to?: string;
};

/** Every change of the stock of an outlet, the newest first, in parts. */
export function movementsQuery(
  outletId: string,
  params: ListStockMovementsParams,
) {
  const [address, ...rest] = getListStockMovementsQueryKey(outletId, params);
  return infiniteQueryOptions({
    // Not the key of a single part, which holds another answer.
    queryKey: [address, ...rest, "in parts"],
    queryFn: ({ pageParam: cursor, signal }) =>
      listStockMovements(
        outletId,
        { ...params, limit: pageSize, cursor },
        { signal },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.nextCursor : undefined,
    staleTime: 60 * 1000,
    // Never the rows of another outlet under the name of this one.
    placeholderData: (last, lastQuery) =>
      lastQuery?.queryKey[0] === address ? last : undefined,
  });
}

/** Those of the address. Without both of them there is no limit. */
export type CountFilters = { from?: string; to?: string };

/** Every stock count of an outlet, the newest first, in parts. */
export function countsQuery(outletId: string, params: ListStockCountsParams) {
  const [address, ...rest] = getListStockCountsQueryKey(outletId, params);
  return infiniteQueryOptions({
    // Not the key of a single part, which holds another answer.
    queryKey: [address, ...rest, "in parts"],
    queryFn: ({ pageParam: cursor, signal }) =>
      listStockCounts(
        outletId,
        { ...params, limit: pageSize, cursor },
        { signal },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.nextCursor : undefined,
    staleTime: 60 * 1000,
    // Never the rows of another outlet under the name of this one.
    placeholderData: (last, lastQuery) =>
      lastQuery?.queryKey[0] === address ? last : undefined,
  });
}

/** One stock count with its lines. Null when the outlet has no such count. */
export function countQuery(outletId: string, id: string) {
  return queryOptions({
    // Not the key of the plain answer, which is another one.
    queryKey: [...getGetStockCountQueryKey(outletId, id), "or null"],
    queryFn: async ({ signal }): Promise<StockCount | null> => {
      try {
        return (await getStockCount(outletId, id, { signal })).result;
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-220001")) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
  });
}

/** What runs low or is below zero, the way Beranda counts it. */
export function stockAlertsQuery(outletId: string) {
  const params = { outletId };
  return queryOptions({
    queryKey: [...getListStockAlertsQueryKey(params), "all"],
    queryFn: ({ signal }) =>
      readAllPages((page) =>
        listStockAlerts({ ...params, ...page }, { signal }),
      ),
    staleTime: 60 * 1000,
  });
}

const onlyIngredients = { isIngredient: true, sort: "name" } as const;

export type Ingredients = { isComplete: boolean; byId: Map<string, Item> };

/**
 * The ingredients by id, the archived ones included. A level does not say
 * whether its item is one, nor whether the stock of the item is still tracked.
 */
export const ingredientsQuery = queryOptions({
  queryKey: [...getListItemsQueryKey(onlyIngredients), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) =>
      listItems({ ...onlyIngredients, ...page }, { signal }),
    ),
  select: ({ rows, isComplete }: List<Item>): Ingredients => ({
    isComplete,
    byId: new Map(rows.map((item) => [item.id, item])),
  }),
  staleTime: 5 * 60 * 1000,
});

const byName = { sort: "name" } as const;

/** The whole catalogue, the archived items included. */
export const catalogueQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListItemsQueryKey(byName), "all"],
  queryFn: ({ signal }) =>
    readAllPages((page) => listItems({ ...byName, ...page }, { signal }), {
      maxPages: Infinity,
    }),
  staleTime: 60 * 1000,
});

/** An item to choose. `secondary` is its unit. */
export type StockItem = Required<ComboBoxOption>;

const searchSize = 50;

/**
 * The first items that fit a part of a name: those of the catalogue whose stock
 * is tracked, by a whole barcode too, or what the outlet has a stock of.
 */
export function itemSearchQuery(
  source: "catalogue" | "outlet",
  outletId: string,
  text: string,
) {
  const search = { search: text || undefined, pageSize: searchSize };
  const isCatalogue = source === "catalogue";
  return queryOptions({
    // Not the key of a list, which holds another answer.
    queryKey: [
      ...(isCatalogue
        ? getListItemsQueryKey(search)
        : getListStockLevelsQueryKey(outletId, search)),
      "choices",
    ],
    queryFn: async ({
      signal,
    }): Promise<{ items: StockItem[]; isCut: boolean }> => {
      if (!isCatalogue) {
        const { result } = await listStockLevels(
          outletId,
          { ...search, sort: "itemName" },
          { signal },
        );
        return {
          items: result.map(({ itemId, itemName, unit }) => ({
            id: itemId,
            name: itemName,
            secondary: unit,
          })),
          isCut: false,
        };
      }
      const { result } = await listItems(
        { ...search, isActive: true, sort: "name" },
        { signal },
      );
      return {
        // The API has no filter for it.
        items: result
          .filter(({ isStocked }) => isStocked)
          .map(({ id, name, unit }) => ({ id, name, secondary: unit })),
        isCut: result.length === searchSize,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** After a write that changed the stock of an outlet. */
export function readStockAgain(
  queryClient: QueryClient,
  outletId: string,
): Promise<void> {
  const address = `/api/outlets/${outletId}`;
  return invalidateReads(
    queryClient,
    `${address}/stock-levels`,
    `${address}/stock-movements`,
    `${address}/stock-counts`,
    "/api/stock-alerts",
  );
}
