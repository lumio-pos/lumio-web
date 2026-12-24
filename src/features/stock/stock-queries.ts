import { type QueryClient, queryOptions } from "@tanstack/react-query";
import type { ComboBoxOption } from "../../components/ui/combo-box/combo-box.tsx";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import { type List, readAllPages } from "../../lib/api/all-pages.ts";
import {
  getGetStockLevelQueryKey,
  getListItemsQueryKey,
  getListStockAlertsQueryKey,
  getListStockLevelsQueryKey,
  getListStockLevelsQueryOptions,
  getStockLevel,
  listItems,
  listStockAlerts,
  listStockLevels,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Item,
  Session,
  StockLevel,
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

/** All of the stock of an outlet, up to 1,000 items. */
export function allLevelsQuery(outletId: string) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListStockLevelsQueryKey(outletId), "all"],
    queryFn: ({ signal }) =>
      readAllPages((page) =>
        listStockLevels(outletId, { ...page, sort: "itemName" }, { signal }),
      ),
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

/** An item to choose. `secondary` is its unit. */
export type StockItem = Required<ComboBoxOption>;

const searchSize = 50;

/**
 * The first items that fit a part of a name or a whole barcode. Who may not see
 * the catalogue finds what the outlet has a stock of.
 */
export function itemSearchQuery(
  { permissions }: Session,
  outletId: string,
  text: string,
) {
  const search = { search: text || undefined, pageSize: searchSize };
  const hasCatalogue = permissions.includes("catalogue.view");
  return queryOptions({
    // Not the key of a list, which holds another answer.
    queryKey: [
      ...(hasCatalogue
        ? getListItemsQueryKey(search)
        : getListStockLevelsQueryKey(outletId, search)),
      "choices",
    ],
    queryFn: async ({
      signal,
    }): Promise<{ items: StockItem[]; isCut: boolean }> => {
      if (!hasCatalogue) {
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
