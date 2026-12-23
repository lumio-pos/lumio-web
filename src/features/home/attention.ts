import { queryOptions, skipToken } from "@tanstack/react-query";
import { type List, readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListShiftsQueryKey,
  getListStockAlertsQueryKey,
  listShifts,
  listStockAlerts,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  ListShiftsParams,
  Session,
  Shift,
  ShiftListBody,
  StockAlert,
} from "../../lib/api/generated/model/index.valibot.ts";
import { addDays } from "../../lib/business-date.ts";
import { outletScope } from "../../lib/outlets.ts";
import { isSilent } from "./devices.ts";
import { type HomeOutlet, todayRange } from "./outlets.ts";

export function stockAlertsQuery(session: Session) {
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [...getListStockAlertsQueryKey(), "all", outletScope(session)],
    queryFn: ({ signal }) =>
      readAllPages((page) => listStockAlerts(page, { signal })),
    staleTime: 60 * 1000,
  });
}

/**
 * The newest 200 closed shifts of today and yesterday. Yesterday, because a
 * shop closes after its owner went home. Nothing is asked for until the outlets
 * are there.
 */
export function closedShiftsQuery(
  session: Session,
  outlets: HomeOutlet[] | undefined,
) {
  const params = outlets && paramsFor(outlets);
  return queryOptions({
    queryKey: [...getListShiftsQueryKey(params), outletScope(session)],
    queryFn: params
      ? ({ signal }) => listShifts(params, { signal })
      : skipToken,
    select: toList,
    staleTime: 60 * 1000,
  });
}

function paramsFor(outlets: HomeOutlet[]): ListShiftsParams {
  const { from, to } = todayRange(outlets);
  return {
    status: "closed",
    businessDateFrom: addDays(from, -1),
    businessDateTo: to,
    limit: 200,
  };
}

function toList({ result, meta }: ShiftListBody): List<Shift> {
  return { rows: result, isComplete: !meta.hasMore };
}

type Found<Kind extends string, Row> = List<Row> & { kind: Kind };

export type AttentionFinding =
  | Found<"lowStock" | "negativeStock", StockAlert>
  | Found<"silentDevice", Device>
  | Found<"cashDifference", Shift>;

type Sources = {
  /** Undefined when the role may not see them or they could not be read. */
  alerts: List<StockAlert> | undefined;
  devices: List<Device> | undefined;
  shifts: List<Shift> | undefined;
};

/** What there is to check in the outlets, by kind and also when it is nothing. */
export function findAttention(
  { alerts, devices, shifts }: Sources,
  outlets: HomeOutlet[],
  now: Date,
): AttentionFinding[] {
  const todays = new Map(outlets.map(({ id, today }) => [id, today]));
  const findings: AttentionFinding[] = [];

  if (alerts) {
    const { isComplete } = alerts;
    const rows = alerts.rows.filter(({ outletId }) => todays.has(outletId));
    // A level below zero can be under its threshold too, and counts once.
    findings.push(
      {
        kind: "lowStock",
        rows: rows.filter(({ isLow, isNegative }) => isLow && !isNegative),
        isComplete,
      },
      {
        kind: "negativeStock",
        rows: rows.filter(({ isNegative }) => isNegative),
        isComplete,
      },
    );
  }
  if (devices) {
    findings.push({
      kind: "silentDevice",
      rows: devices.rows.filter(
        (device) =>
          todays.has(device.outletId) &&
          device.state !== "revoked" &&
          isSilent(device, now),
      ),
      isComplete: devices.isComplete,
    });
  }
  if (shifts) {
    findings.push({
      kind: "cashDifference",
      rows: shifts.rows.filter(({ outletId, businessDate, cashDifference }) => {
        const today = todays.get(outletId);
        const isRecent =
          today !== undefined &&
          (businessDate === today || businessDate === addDays(today, -1));
        // Null when nobody counted the cash.
        return isRecent && cashDifference !== null && cashDifference !== 0;
      }),
      isComplete: shifts.isComplete,
    });
  }
  return findings;
}
