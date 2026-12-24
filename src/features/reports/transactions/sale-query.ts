import { queryOptions } from "@tanstack/react-query";
import {
  getGetSaleQueryKey,
  getSale,
} from "../../../lib/api/generated/endpoints.ts";
import { nullOn } from "../../../lib/api/null-on.ts";

/** One receipt. Null when there is none. */
export function saleQuery(id: string) {
  return queryOptions({
    // Not the key of the generated query, which holds another answer.
    queryKey: [...getGetSaleQueryKey(id), "or null"],
    queryFn: ({ signal }) =>
      nullOn(
        "E-400001",
        getSale(id, { signal }).then(({ result }) => result),
      ),
    staleTime: 60 * 1000,
  });
}
