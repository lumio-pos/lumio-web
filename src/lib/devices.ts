import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "./api/all-pages.ts";
import {
  getListDevicesQueryKey,
  listDevices,
} from "./api/generated/endpoints.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";
import { outletScope } from "./outlets.ts";

/** The tills of every outlet of the person, the revoked ones included. */
export function devicesQuery(session: Session) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListDevicesQueryKey(), "all", outletScope(session)],
    queryFn: ({ signal }) =>
      readAllPages((page) => listDevices(page, { signal })),
    staleTime: 60 * 1000,
  });
}
