import { useQuery } from "@tanstack/react-query";
import type { DateRange } from "../../components/date-range-filter.tsx";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  addDays,
  businessDateAt,
  todayRange,
} from "../../lib/business-date.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { dateParam, idParam } from "../../lib/search-params.ts";

/** What stands in the address of every tab and goes along to the next one. */
export const reportParams = {
  outletId: idParam,
  from: dateParam,
  to: dateParam,
};

export type ReportFilters = { outletId?: string; from?: string; to?: string };

/** Of one report, both ends counted. The API refuses more. */
export const maxDays = 93;

export type ReportView = ReturnType<typeof useReportView>;

/** Which outlets and which of their days the tabs show. */
export function useReportView(session: Session, filters: ReportFilters) {
  const { outletId } = filters;
  const outletList = useQuery(outletsQuery(session));
  const isForeign =
    outletId !== undefined && !session.outletIds.includes(outletId);
  const outlets =
    outletList.data && !isForeign
      ? outletsInView(outletList.data, outletId)
      : undefined;
  const today = outlets?.length
    ? todayRange(datesAt(new Date(), outlets).map((date) => ({ today: date })))
    : undefined;
  const range = today && toRange(filters, today);
  return {
    filters,
    outletList,
    /** The address names an outlet of others, so nothing is asked. */
    isForeign,
    /** Undefined until the list is there. Empty before the first outlet. */
    outlets,
    today,
    range,
    /** What every report of these days is asked for with. */
    params: range && {
      businessDateFrom: range.from,
      businessDateTo: range.to,
      outletId,
    },
  };
}

/**
 * The outlets that tell which day is today: the chosen one, or else the active
 * ones. When all are archived, their sales can still be read.
 */
export function outletsInView(
  outlets: Outlet[],
  outletId: string | undefined,
): Outlet[] {
  const chosen = outlets.filter(({ id }) => id === outletId);
  const active = outlets.filter(({ isActive }) => isActive);
  return [chosen, active].find(({ length }) => length > 0) ?? outlets;
}

/** What each of the outlets calls today at that moment. */
export function datesAt(moment: Date, outlets: Outlet[]): string[] {
  return outlets.map((outlet) => businessDateAt(moment, outlet));
}

/** The last seven days, unless the address has dates that a report can show. */
export function toRange({ from, to }: ReportFilters, today: DateRange) {
  const isPossible =
    from !== undefined &&
    to !== undefined &&
    from <= to &&
    to <= today.to &&
    to < addDays(from, maxDays);
  return isPossible
    ? { from, to }
    : { from: addDays(today.from, -6), to: today.to };
}
