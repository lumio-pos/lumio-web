import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { hasFailed, isLoading } from "../../lib/query-state.ts";
import { type OfferItem, offerItemsQuery } from "./offer-items-queries.ts";

/**
 * Knows the products of an offer by id: those that it has when the form opens,
 * and those that the person picks since.
 */
export function useOfferItems(storedIds: string[], canView: boolean) {
  const [ids] = useState(storedIds);
  const [picked, setPicked] = useState<OfferItem[]>([]);
  const stored = useQuery({
    ...offerItemsQuery(ids),
    enabled: canView && ids.length > 0,
  });
  const items = new Map(
    [...(stored.data ?? []), ...picked].map((item) => [item.id, item]),
  );
  return {
    items,
    /** Until the names of the stored ones have come. */
    isLoading: ids.length > 0 && isLoading(stored),
    hasFailed: hasFailed(stored),
    isRetrying: stored.isFetching,
    retry: stored.refetch,
    remember: (item: OfferItem) => setPicked((last) => [...last, item]),
  };
}

export type OfferItems = ReturnType<typeof useOfferItems>;
