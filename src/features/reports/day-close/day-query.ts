import { queryOptions, useQuery } from "@tanstack/react-query";
import * as v from "valibot";
import {
  getDayCloseReport,
  getGetDayCloseReportQueryKey,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  DayCloseReport,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../../lib/api/request.ts";
import { outletsQuery } from "../../../lib/outlets.ts";
import { hasFailed } from "../../../lib/query-state.ts";
import { dateParam, idParam } from "../../../lib/search-params.ts";

export type DayAddress = { outletId: string; businessDate: string };

const dayParams = v.object({ outletId: idParam, businessDate: dateParam });

/** Undefined for an address that the API would refuse. */
export function toDayAddress(params: DayAddress): DayAddress | undefined {
  const { outletId, businessDate } = v.parse(dayParams, params);
  return outletId && businessDate ? { outletId, businessDate } : undefined;
}

/**
 * Null for a day that has not begun in the outlet, because an error goes away
 * as soon as the query asks again.
 */
function dayQuery({ outletId, businessDate }: DayAddress) {
  return queryOptions({
    // Not the key of the generated query, which holds another answer.
    queryKey: [
      ...getGetDayCloseReportQueryKey(outletId, businessDate),
      "or null",
    ],
    queryFn: async ({ signal }) => {
      try {
        const { result } = await getDayCloseReport(outletId, businessDate, {
          signal,
        });
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-100008")) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
  });
}

export type DayView = ReturnType<typeof useDay>;

/** What every page of a day reads: its report, and the name of its outlet. */
export function useDay(session: Session, address: DayAddress) {
  const isForeign = !session.outletIds.includes(address.outletId);
  const report = useQuery({ ...dayQuery(address), enabled: !isForeign });
  const outletList = useQuery(outletsQuery(session));
  const outlet = outletList.data?.find(({ id }) => id === address.outletId);
  const failed = [report, outletList].filter(hasFailed);
  // Somebody took the outlet from the person after the session was read.
  if (outletList.data && !outlet) failed.push(outletList);
  return {
    /** The address names an outlet of others, so nothing is asked. */
    isForeign,
    isUnknown: report.data === null,
    /** Both are undefined until they are there. */
    day: report.data ?? undefined,
    outlet,
    /** What to ask again. */
    failed,
  };
}

/** Whether the day is not over, by the clock of the server. */
export function isRunning({
  generatedAt,
  businessDayEndsAt,
}: DayCloseReport): boolean {
  return Date.parse(generatedAt) < Date.parse(businessDayEndsAt);
}
