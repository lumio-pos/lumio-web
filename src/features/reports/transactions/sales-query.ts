import {
  infiniteQueryOptions,
  keepPreviousData,
  skipToken,
} from "@tanstack/react-query";
import {
  getListSalesQueryKey,
  listSales,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  ListSalesParams,
  SaleSummary,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../../lib/outlets.ts";

type Part = { sales: SaleSummary[]; next: Start | undefined };

/** Where a part of the list starts, and which number the search is for. */
type Start = { number: "receiptNumber" | "orderNumber"; cursor?: string };

const firstStart: Start = { number: "receiptNumber" };

/**
 * The newest sales first, fifty at a time. The search takes the whole number of
 * a receipt or of an order. Without the params nothing is asked for yet.
 */
export function salesQuery(
  session: Session,
  params: ListSalesParams | undefined,
  search: string | undefined,
) {
  return infiniteQueryOptions({
    queryKey: [
      ...getListSalesQueryKey(params),
      "in parts",
      search,
      outletScope(session),
    ],
    queryFn: params
      ? ({ pageParam, signal }) => readPart(params, search, pageParam, signal)
      : skipToken,
    initialPageParam: firstStart,
    getNextPageParam: ({ next }: Part) => next,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });
}

async function readPart(
  params: ListSalesParams,
  search: string | undefined,
  { number, cursor }: Start,
  signal: AbortSignal,
): Promise<Part> {
  const { result, meta } = await listSales(
    { ...params, ...(search && { [number]: search }), limit: 50, cursor },
    { signal },
  );
  // The API has no search for either of the two numbers.
  const isNoReceipt = result.length === 0 && cursor === undefined;
  if (search && isNoReceipt && number === "receiptNumber") {
    return readPart(params, search, { number: "orderNumber" }, signal);
  }
  return {
    sales: result,
    next: meta.hasMore ? { number, cursor: meta.nextCursor } : undefined,
  };
}
