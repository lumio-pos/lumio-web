import type { IntlShape } from "react-intl";
import type { Outlet } from "../../../lib/api/generated/model/index.valibot.ts";
import {
  formatShortDateTime,
  formatTime,
  zoneOfOutlets,
} from "../../../lib/format.ts";

/**
 * For a time in an outlet, by the clock there. It names its zone when one of the
 * zones in view has another time than the clock here.
 */
export function zoneOf(
  intl: IntlShape,
  instant: string,
  timeZone: string,
  zonesInView = [timeZone],
) {
  const inView = zonesInView.map((zone) => ({ timeZone: zone }));
  const { hasZoneLabel } = zoneOfOutlets(intl, instant, inView);
  return { timeZone, hasZoneLabel };
}

type RowsInView = {
  /** All of the person. */
  outlets: Outlet[];
  /** The rows can be of several outlets. */
  hasOutletNames: boolean;
  /** The rows can be of several dates. */
  hasDates: boolean;
};

/** When a row of a list happened, by the clock of its outlet. */
export function formatRowTime(
  intl: IntlShape,
  instant: string,
  outletId: string,
  { outlets, hasOutletNames, hasDates }: RowsInView,
): string {
  const outlet = outlets.find(({ id }) => id === outletId);
  // An outlet that the person has got since the list of them was read.
  if (!outlet) return "—";
  const zone = zoneOf(
    intl,
    instant,
    outlet.timeZone,
    hasOutletNames ? outlets.map(({ timeZone }) => timeZone) : undefined,
  );
  return hasDates
    ? formatShortDateTime(intl, instant, zone)
    : formatTime(intl, instant, zone);
}
