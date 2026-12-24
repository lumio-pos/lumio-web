import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { pageSize } from "../../components/ui/pagination/pagination.tsx";
import {
  getDevice,
  getGetDeviceQueryKey,
  getListDevicesQueryKey,
  listDevices,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { nullOn } from "../../lib/api/null-on.ts";
import { outletScope } from "../../lib/outlets.ts";

/** What the address says about the list. */
export type DeviceFilters = { outletId?: string; status?: Device["state"] };

/**
 * One page of the devices that the filters leave, by name. Null when the person
 * no longer works in the outlet.
 */
export function devicePageQuery(
  session: Session,
  { outletId, status }: DeviceFilters,
  page: number,
) {
  const params = { page, pageSize, outletId, state: status };
  return queryOptions({
    queryKey: [...getListDevicesQueryKey(params), outletScope(session)],
    queryFn: ({ signal }) =>
      nullOn("E-180002", listDevices(params, { signal })),
    staleTime: 60_000,
    // Nothing tells the page that a tablet has connected.
    refetchOnWindowFocus: "always",
    placeholderData: keepPreviousData,
  });
}

/** One device. Null when there is none that the person may see. */
export function deviceQuery(deviceId: string) {
  return queryOptions({
    queryKey: getGetDeviceQueryKey(deviceId),
    queryFn: ({ signal }) =>
      nullOn("E-170001", getDevice(deviceId, { signal })),
    staleTime: 60_000,
  });
}
