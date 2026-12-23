import type {
  Outlet,
  SalesSummaryReport,
} from "../../lib/api/generated/model/index.valibot.ts";
import { businessDateAt } from "../../lib/business-date.ts";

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
