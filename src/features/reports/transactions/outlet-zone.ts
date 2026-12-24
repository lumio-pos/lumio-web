import type { IntlShape } from "react-intl";
import { formatTime } from "../../../lib/format.ts";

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
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeIn = (zone: string) =>
    formatTime(intl, instant, { timeZone: zone });
  const hasZoneLabel = zonesInView.some(
    (zone) => timeIn(zone) !== timeIn(here),
  );
  return { timeZone, hasZoneLabel };
}
