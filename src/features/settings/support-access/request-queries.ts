import {
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import { readAllPages } from "../../../lib/api/all-pages.ts";
import {
  getListSupportAccessEventsQueryKey,
  getListSupportAccessRequestsQueryKey,
  listSupportAccessEvents,
  listSupportAccessRequests,
} from "../../../lib/api/generated/endpoints.ts";
import type { SupportAccessRequest } from "../../../lib/api/generated/model/index.valibot.ts";
import { nullOn } from "../../../lib/api/null-on.ts";

/**
 * Every request, the newest first. Null when the person no longer works in all
 * outlets.
 *
 * One list for the cards and the history. The API filters by one state only, and
 * the history has two. Lists that are read apart could also show a request twice
 * or not at all when it ends between them.
 */
export const requestsQuery = queryOptions({
  // Not the key of a single page, which holds another answer.
  queryKey: [...getListSupportAccessRequestsQueryKey(), "all"],
  queryFn: ({ signal }) => nullOn("E-180002", readAllRequests(signal)),
  staleTime: 60_000,
  // Nothing tells the page about a new request, and the banner that leads to it
  // can know of one that an earlier visit did not find.
  refetchOnMount: "always",
  refetchOnWindowFocus: "always",
  refetchInterval: ({ state }) => untilNextEnd(state.data ?? []),
});

async function readAllRequests(signal: AbortSignal) {
  const { rows } = await readAllPages(
    (page) => listSupportAccessRequests(page, { signal }),
    { maxPages: Infinity },
  );
  // A request that comes in between two pages moves the last one of the first
  // page to the second. None ever goes away, so there is no gap.
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

/**
 * The API decides when a request is over, so the page asks again at that moment.
 * When the clock here is fast it asks later and later.
 */
function untilNextEnd(requests: SupportAccessRequest[]): number | false {
  const now = Date.now();
  const waits = requests.flatMap(({ state, answerBy, expiresAt }) => {
    const end =
      state === "waiting" ? answerBy : state === "running" ? expiresAt : null;
    if (end === null) return [];
    const left = Date.parse(end) - now;
    return left > 0 ? left : Math.max(5000, -left);
  });
  return waits.length > 0 && Math.min(...waits);
}

/** Shows the answer of a write before the list is read again. */
export function putRequest(
  queryClient: QueryClient,
  request: SupportAccessRequest,
): void {
  queryClient.setQueryData(requestsQuery.queryKey, (requests) =>
    requests?.map((each) => (each.id === request.id ? request : each)),
  );
}

/** What happened with one request, the newest first, in parts. */
export function eventsQuery(requestId: string) {
  const params = { requestId, limit: 50 };
  return infiniteQueryOptions({
    // Not the key of a single part, which holds another answer.
    queryKey: [...getListSupportAccessEventsQueryKey(params), "in parts"],
    queryFn: ({ pageParam: cursor, signal }) =>
      listSupportAccessEvents({ ...params, cursor }, { signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.nextCursor : undefined,
    staleTime: 60_000,
    // Support can read on while the access runs.
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}
