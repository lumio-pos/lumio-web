import type { IntlShape } from "react-intl";
import { zoneOfOutlets } from "../../../lib/format.ts";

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
