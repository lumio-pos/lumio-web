import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListDevicesQueryKey,
  listDevices,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../lib/outlets.ts";
import { useUndatedQuery } from "./use-undated-query.ts";

/** The tills of every outlet, the revoked ones included. */
function devicesQuery(session: Session) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListDevicesQueryKey(), "all", outletScope(session)],
    queryFn: ({ signal }) =>
      readAllPages((page) => listDevices(page, { signal })),
    staleTime: 60 * 1000,
  });
}

/**
 * The tills, and the time of the server when they were read, which their ages go
 * by. The sales can be of another time: when the person comes back, one of the
 * two can fail or arrive later.
 */
export function useDevices(
  session: Session,
  /** The milliseconds that the server is ahead of the clock of the browser. */
  serverLead: number,
) {
  const devices = useUndatedQuery({
    ...devicesQuery(session),
    enabled: session.permissions.includes("devices.view"),
  });
  return { ...devices, readAt: new Date(devices.dataUpdatedAt + serverLead) };
}

/**
 * Since when the server waits for a sync of the till. A till that was enrolled
 * again has the time to start that a new one has.
 */
export function waitsSince({ lastSyncAt, enrolledAt }: Device): number {
  const enrolled = Date.parse(enrolledAt);
  return lastSyncAt === null
    ? enrolled
    : Math.max(enrolled, Date.parse(lastSyncAt));
}

/** Whether the server waits for a day or longer, so that sales may be missing. */
export function isSilent(device: Device, now: Date): boolean {
  return now.getTime() - waitsSince(device) >= 24 * 60 * 60_000;
}

export type Age = { unit: "minutes" | "hours" | "days"; count: number };

/** How long ago it was, rounded down. */
export function ageOf(time: number, now: Date): Age {
  // The time of the server is known to a few seconds only, so a sync can seem
  // to be still to come.
  const minutes = Math.max(0, Math.floor((now.getTime() - time) / 60_000));
  const hours = Math.floor(minutes / 60);
  if (hours >= 48) return { unit: "days", count: Math.floor(hours / 24) };
  if (hours >= 1) return { unit: "hours", count: hours };
  return { unit: "minutes", count: minutes };
}

/**
 * The till of the outlet that has not synced for the longest time. One such
 * till is enough to make the figures of the outlet incomplete.
 */
export function longestWaiting(
  devices: Device[],
  outletId: string,
): Device | undefined {
  return devices
    .filter((device) => device.outletId === outletId)
    .filter(({ state }) => state !== "revoked")
    .sort((a, b) => waitsSince(a) - waitsSince(b))
    .at(0);
}
