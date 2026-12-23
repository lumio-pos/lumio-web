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
import { useUndatedQuery } from "./failure.ts";
import { outletScope } from "./outlets.ts";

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
function waitsSince({ lastSyncAt, enrolledAt }: Device): number {
  const enrolled = Date.parse(enrolledAt);
  return lastSyncAt === null
    ? enrolled
    : Math.max(enrolled, Date.parse(lastSyncAt));
}

/** False for a till that was enrolled again and has not synced since. */
export function hasSynced({ lastSyncAt, enrolledAt }: Device): boolean {
  return (
    lastSyncAt !== null && Date.parse(lastSyncAt) >= Date.parse(enrolledAt)
  );
}

export type Wait = {
  unit: "minutes" | "hours" | "days";
  count: number;
  /** A day or longer, so that sales may be missing from the figures. */
  isSilent: boolean;
};

/** How long the server has waited for a sync of the till, rounded down. */
export function waitOf(device: Device, now: Date): Wait {
  // The time of the server is known to a few seconds only, so a sync can seem
  // to be still to come.
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - waitsSince(device)) / 60_000),
  );
  const hours = Math.floor(minutes / 60);
  const isSilent = hours >= 24;
  if (hours >= 48) {
    return { unit: "days", count: Math.floor(hours / 24), isSilent };
  }
  if (hours >= 1) return { unit: "hours", count: hours, isSilent };
  return { unit: "minutes", count: minutes, isSilent };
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
