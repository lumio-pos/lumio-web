import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListTendersQueryKey,
  listTenders,
} from "../../lib/api/generated/endpoints.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";

/** Every payment method of the business, the ones that are off included. */
export const tendersQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListTendersQueryKey(), "all"],
  queryFn: async ({ signal }) => {
    const { rows } = await readAllPages((page) =>
      listTenders(page, { signal }),
    );
    return rows;
  },
});

/** One that is turned off leaves the list of every outlet at once. */
export function readTendersAgain(queryClient: QueryClient): Promise<void> {
  return invalidateReads(queryClient, "/api/tenders", "/api/outlets");
}
