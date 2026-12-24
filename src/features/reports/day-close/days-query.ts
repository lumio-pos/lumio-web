import { queryOptions, skipToken } from "@tanstack/react-query";
import type { DateRange } from "../../../components/date-range-filter.tsx";
import {
  getListDayCloseReportsQueryKey,
  listDayCloseReports,
} from "../../../lib/api/generated/endpoints.ts";
import type { DayCloseSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../../lib/api/request.ts";
import { addDays } from "../../../lib/business-date.ts";
import { maxDays, type ReportView } from "../report-view.ts";

export type OutletDays = {
  outletId: string;
  /** What the outlet calls today. */
  today: string;
  /** One for each date of the range, the latest first. */
  days: DayCloseSummary[];
};

export function daysQuery({ outletId = "", range, today }: ReportView) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListDayCloseReportsQueryKey(outletId),
      "days",
      range,
      today?.to,
    ],
    queryFn:
      range && today
        ? ({ signal }) => readDays(outletId, range, today.to, signal)
        : skipToken,
    staleTime: 60 * 1000,
  });
}

/**
 * The API refuses a date that has not begun in the outlet. The browser can be a
 * day ahead of it: see `businessDateAt`, and its clock can be wrong.
 */
async function readDays(
  outletId: string,
  { from, to }: DateRange,
  today: string,
  signal: AbortSignal,
): Promise<OutletDays> {
  try {
    return { outletId, today, days: await read(from, to) };
  } catch (error) {
    const isAhead =
      to === today && error instanceof ApiError && error.hasCode("E-100008");
    if (!isAhead) throw error;
    const yesterday = addDays(today, -1);
    const days = await read(from === today ? yesterday : from, yesterday);
    return { outletId, today: yesterday, days };
  }

  async function read(businessDateFrom: string, businessDateTo: string) {
    const { result } = await listDayCloseReports(
      outletId,
      { businessDateFrom, businessDateTo, pageSize: maxDays },
      { signal },
    );
    return result;
  }
}
