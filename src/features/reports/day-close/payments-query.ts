import { keepPreviousData } from "@tanstack/react-query";
import { pageSize } from "../../../components/ui/pagination/pagination.tsx";
import { getListDayCloseTenderPaymentsQueryOptions } from "../../../lib/api/generated/endpoints.ts";
import type { DayAddress } from "./day-query.ts";

export type PaymentFilters = {
  /** A whole reference number. */
  search?: string;
  tenderId?: string;
  /** Only the ones that nobody can look up at the bank. */
  noReference?: true;
  /** From the second one on. */
  page?: number;
};

export function paymentsQuery(
  { outletId, businessDate }: DayAddress,
  { search, tenderId, noReference, page = 1 }: PaymentFilters,
) {
  return getListDayCloseTenderPaymentsQueryOptions(
    outletId,
    businessDate,
    {
      referenceNumber: search,
      tenderId,
      hasReference: noReference ? false : undefined,
      sort: "-paidAt",
      page,
      pageSize,
    },
    { query: { placeholderData: keepPreviousData, staleTime: 60 * 1000 } },
  );
}
