import { infiniteQueryOptions, keepPreviousData } from "@tanstack/react-query";
import type { DateRange } from "../../../components/date-range-filter.tsx";
import {
  getListAuditEventsQueryKey,
  listAuditEvents,
} from "../../../lib/api/generated/endpoints.ts";
import type { ListAuditEventsParams } from "../../../lib/api/generated/model/index.valibot.ts";
import { addDays, startOfDate } from "../../../lib/business-date.ts";
import { actionsOf, type DataName, dataOf } from "./entry-actions.ts";

/** A shop has more entries of this one than of all the others together. */
export const saleAction = "sale.create";

/** Those of the address. What is left out does not filter. */
export type LogFilters = {
  from?: string;
  to?: string;
  /** Who acted: a person, or a tablet that did it alone or for a person. */
  staffId?: string;
  deviceId?: string;
  /** Left out beside an `action`, which says it too. */
  entityType?: DataName;
  action?: string;
  /** Counts only where the kind of data is open. */
  excludeAction?: typeof saleAction;
  /** One record of the `entityType`. */
  entityId?: string;
};

/** The dates of the address, when both are there and in their order. */
export function rangeIn({ from, to }: LogFilters): DateRange | undefined {
  return from !== undefined && to !== undefined && from <= to
    ? { from, to }
    : undefined;
}

/** The kind of data that the filters are about. */
export function dataIn({ entityType, action }: LogFilters) {
  return action === undefined ? entityType : dataOf(action);
}

/** Of a kind of data that has a single one, such as a refund. */
export function onlyActionOf(data: DataName | undefined): string | undefined {
  const actions = data ? actionsOf(data) : [];
  return actions.length === 1 ? actions[0] : undefined;
}

/** Whether all but the sales show. Of one kind of data it would leave all or nothing. */
export function isWithoutSales(filters: LogFilters): boolean {
  return filters.excludeAction !== undefined && dataIn(filters) === undefined;
}

/** What the API is asked for. The dates are whole days in the zone. */
export function toParams(
  filters: LogFilters,
  timeZone: string,
): ListAuditEventsParams {
  const { staffId, deviceId, entityType, entityId } = filters;
  const range = rangeIn(filters);
  const action = filters.action ?? onlyActionOf(entityType);
  const startOf = (date: string) => startOfDate(date, timeZone).toISOString();
  return {
    from: range && startOf(range.from),
    to: range && startOf(addDays(range.to, 1)),
    actorStaffId: staffId,
    actorDeviceId: staffId === undefined ? deviceId : undefined,
    action,
    excludeAction: isWithoutSales(filters) ? filters.excludeAction : undefined,
    // The id is enough for all that happened to a record.
    entityType: action || entityId ? undefined : entityType,
    entityId,
  };
}

/** The newest entries first, in parts. */
export function logQuery(params: ListAuditEventsParams) {
  return infiniteQueryOptions({
    // Not the key of a single part, which holds another answer.
    queryKey: [...getListAuditEventsQueryKey(params), "in parts"],
    queryFn: ({ pageParam: cursor, signal }) =>
      listAuditEvents({ ...params, limit: 50, cursor }, { signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.nextCursor : undefined,
    staleTime: 60 * 1000,
    // What the person has just changed elsewhere has to be in it.
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
  });
}
