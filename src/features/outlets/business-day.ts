import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";

/** "02.00" for the cut-off "02:00". */
export function formatCutoff(cutoff: string): string {
  return cutoff.replace(":", ".");
}

/**
 * The instant from which a saved change of the zone or the cut-off counts.
 * Undefined when none is waiting. The API gives the new values only, so until
 * then nobody can tell those of now.
 */
export function waitingChangeOf(outlet: Outlet): string | undefined {
  const start = outlet.businessDayEffectiveFrom;
  return start !== null && Date.parse(start) > Date.now() ? start : undefined;
}
