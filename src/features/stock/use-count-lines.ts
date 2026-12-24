import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { toCountLines } from "./count.ts";
import {
  allLevelsQuery,
  catalogueQuery,
  type Ingredients,
} from "./stock-queries.ts";

/**
 * What there is to count in an outlet. Both lists are read to their end,
 * because nobody would miss an item that is not there. A role that may not see
 * the catalogue counts what the outlet has a stock of.
 */
export function useCountLines(
  session: Session,
  outletId: string,
  /** The items that somebody has typed in, with a comma between them. */
  typedIds: string,
) {
  const canViewCatalogue = session.permissions.includes("catalogue.view");
  const levels = useQuery(allLevelsQuery(outletId, Infinity));
  const catalogue = useQuery({ ...catalogueQuery, enabled: canViewCatalogue });
  const queries = canViewCatalogue ? [levels, catalogue] : [levels];
  const failed = queries.filter(hasFailed);
  const { titleRef, retry } = useRetry(failed);

  const stock = levels.data?.rows;
  const items = canViewCatalogue ? catalogue.data?.rows : noItems;
  const lines = useMemo(
    () => stock && items && toCountLines(stock, items, typedIds.split(",")),
    [stock, items, typedIds],
  );
  const ingredients = useMemo((): Ingredients | undefined => {
    const found = items?.filter(({ isIngredient }) => isIngredient);
    return (
      found && {
        isComplete: canViewCatalogue,
        byId: new Map(found.map((item) => [item.id, item])),
      }
    );
  }, [items, canViewCatalogue]);

  return {
    lines,
    ingredients,
    /** The item with this barcode, for a scanner in the search. */
    findByBarcode: (barcode: string) =>
      items?.find((item) => item.barcode === barcode)?.id,
    hasFailed: failed.length > 0,
    isRetrying: failed.some(({ isFetching }) => isFetching),
    titleRef,
    retry,
    readLevelsAgain: levels.refetch,
  };
}

export type CountStock = ReturnType<typeof useCountLines>;

const noItems: never[] = [];
