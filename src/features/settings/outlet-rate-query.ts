import { queryOptions } from "@tanstack/react-query";
import {
  getGetOutletBillSettingsQueryKey,
  getOutletBillSettings,
} from "../../lib/api/generated/endpoints.ts";

/** Whether an outlet has a rate of its own. No list of the API says it. */
export function outletRateQuery(outletId: string) {
  return queryOptions({
    queryKey: getGetOutletBillSettingsQueryKey(outletId),
    queryFn: ({ signal }) =>
      inTurn(() => getOutletBillSettings(outletId, { signal })),
    staleTime: 5 * 60_000,
  });
}

// A business can have fifty outlets.
const mostAtOnce = 6;
let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<Answer>(ask: () => Promise<Answer>): Promise<Answer> {
  if (running < mostAtOnce) running += 1;
  // Gets the place of one that is done, so nobody can come in between.
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await ask();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}
