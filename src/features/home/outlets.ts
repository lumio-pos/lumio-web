import { queryOptions } from "@tanstack/react-query";
import {
  getListOutletsQueryKey,
  listOutlets,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  SalesSummaryReport,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { businessDateAt } from "../../lib/business-date.ts";

const pageSize = 200;

/**
 * Belongs in the key of every answer that covers the outlets of the person.
 * The session is read more often than the rest, and an answer for the outlets
 * of before must not stand beside one for those of now.
 */
export function outletScope({ outletIds }: Session): string[] {
  // The API promises no order.
  return [...outletIds].sort();
}

/** Every outlet the person works in, by name, the archived ones included. */
export function outletsQuery(session: Session) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListOutletsQueryKey(), "all", outletScope(session)],
    queryFn: ({ signal }) => readAllOutlets(signal),
    staleTime: 5 * 60 * 1000,
  });
}

async function readAllOutlets(signal: AbortSignal): Promise<Outlet[]> {
  const outlets: Outlet[] = [];
  for (let page = 1; ; page += 1) {
    const { result, meta } = await listOutlets({ page, pageSize }, { signal });
    outlets.push(...result);
    // Every list by page has a total. Its type is optional, because all answers
    // share one type of `meta`.
    if (page * pageSize >= (meta.total ?? 0)) return outlets;
  }
}

export type HomeOutlet = Pick<Outlet, "id" | "name" | "timeZone"> & {
  /** Its own business date. Other outlets can be on another one. */
  today: string;
};

type View = {
  /** From the address. An id that no active outlet has is no choice. */
  outletId: string | undefined;
  /** Undefined while it loads and after it failed. */
  report: SalesSummaryReport | undefined;
  /** The clock of the browser, for as long as there is no report. */
  now: Date;
};

/**
 * The outlets whose sales the page shows: the chosen one, or else every active
 * one. An archived outlet joins them while it has sales on its own today, so
 * that no sale of today is missing.
 */
export function outletsInView(
  outlets: Outlet[],
  { outletId, report, now }: View,
): HomeOutlet[] {
  // The clock of the server, because the one of a laptop can be wrong.
  const clock = report ? new Date(report.dataAsOf) : now;
  const chosen = outlets.find(
    ({ id, isActive }) => isActive && id === outletId,
  );
  return (chosen ? [chosen] : outlets).flatMap((outlet) => {
    const { id, name, timeZone, isActive } = outlet;
    const today = businessDateAt(clock, outlet);
    const isInView =
      isActive ||
      report?.rows.some(
        (row) => row.outletId === id && row.businessDate === today,
      );
    return isInView ? [{ id, name, timeZone, today }] : [];
  });
}

/**
 * The first and the last date that the outlets call today. They differ while a
 * new day has started in some of them only. Needs at least one outlet.
 */
export function todayRange(outlets: HomeOutlet[]) {
  const dates = outlets.map(({ today }) => today).sort();
  return { from: dates[0], to: dates[dates.length - 1] };
}
