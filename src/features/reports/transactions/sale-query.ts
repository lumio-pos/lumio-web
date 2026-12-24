import { queryOptions } from "@tanstack/react-query";
import {
  getGetSaleQueryKey,
  getSale,
} from "../../../lib/api/generated/endpoints.ts";
import type { Sale } from "../../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../../lib/api/request.ts";

/**
 * One receipt. Null when there is none, because an error goes away as soon as
 * the query asks again.
 */
export function saleQuery(id: string) {
  return queryOptions({
    // Not the key of the generated query, which holds another answer.
    queryKey: [...getGetSaleQueryKey(id), "or null"],
    queryFn: async ({ signal }): Promise<Sale | null> => {
      try {
        return (await getSale(id, { signal })).result;
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-400001")) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
  });
}
