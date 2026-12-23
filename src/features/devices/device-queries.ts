import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import {
  getListDevicesQueryKey,
  listDevices,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../lib/outlets.ts";

/** What the address says about the list. */
export type DeviceFilters = { outletId?: string; status?: Device["state"] };

/** One page of the devices that the filters leave, by name. */
export function devicePageQuery(
  session: Session,
  { outletId, status }: DeviceFilters,
  page: number,
) {
  const params = { page, pageSize, outletId, state: status };
  return queryOptions({
    queryKey: [...getListDevicesQueryKey(params), outletScope(session)],
    queryFn: ({ signal }) => listDevices(params, { signal }),
    staleTime: 60_000,
    // Nothing tells the page that a tablet has connected.
    refetchOnWindowFocus: "always",
    placeholderData: keepPreviousData,
  });
}
