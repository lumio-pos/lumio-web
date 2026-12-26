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

type ViewOptions = {
  /**
   * The tab cannot show all outlets together. Without a choice it shows the
   * first active one, and the address stays as it is for the other tabs.
   */
  isAboutOneOutlet?: boolean;
};

/** Which outlets and which of their days the tabs show. */
export function useReportView(
  session: Session,
  filters: ReportFilters,
  { isAboutOneOutlet = false }: ViewOptions = {},
) {
  const outletList = useQuery(outletsQuery(session));
  const isForeign =
    filters.outletId !== undefined &&
    !session.outletIds.includes(filters.outletId);
  const inView =
    outletList.data && !isForeign
      ? outletsInView(outletList.data, filters.outletId)
      : undefined;
  const outlets = isAboutOneOutlet ? inView?.slice(0, 1) : inView;
  const outletId = isAboutOneOutlet ? outlets?.at(0)?.id : filters.outletId;
  const dates =
    isAboutOneOutlet && outletList.data && outlets?.length
      ? datesOfOne(filters, outlets[0], outletList.data)
      : filters;
  const today = outlets?.length ? todayOf(outlets, dates.to) : undefined;
  const range = today && toRange(dates, today);
  return {
    filters,
    isAboutOneOutlet,
    outletList,
    /** The address names an outlet of others, so nothing is asked. */
    isForeign,
    /** Undefined until the list is there. Empty before the first outlet. */
    outlets,
    /** Undefined for all outlets, and before the list is there. */
    outletId,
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

/**
 * What the outlets call today. Beranda goes by the clock of the API, and the
 * clock of the browser can still be a day behind the end of a link from there.
 */
function todayOf(outlets: Outlet[], end: string | undefined): DateRange {
  const dates = datesAt(new Date(), outlets);
  const today = todayRange(dates.map((date) => ({ today: date })));
  return end === addDays(today.to, 1) ? { ...today, to: end } : today;
}

/**
 * The dates of the address for a tab about one outlet. Today of all outlets can
 * be a date that has begun in another one only, and the API refuses it here. A
 * date that the API itself has given for the outlet stays, although the clock of
 * the browser can be behind it.
 */
function datesOfOne(
  { from, to }: ReportFilters,
  outlet: Outlet,
  all: Outlet[],
): ReportFilters {
  const now = new Date();
  const today = businessDateAt(now, outlet);
  const isOfOthers =
    to !== undefined &&
    to > today &&
    to > outlet.currentBusinessDate &&
    datesAt(now, all).includes(to);
  if (!isOfOthers) return { from, to };
  return { from: from && from > today ? today : from, to: today };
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
