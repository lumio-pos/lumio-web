import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { pageSize } from "../../../components/ui/pagination/pagination.tsx";
import { readAllPages } from "../../../lib/api/all-pages.ts";
import {
  getCashSummaryReport,
  getGetCashSummaryReportQueryKey,
  getListCashMovementReportQueryKey,
  listCashMovementReport,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  CashMovementReason,
  CashMovementReportRow,
  ListCashMovementReportParams,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../../lib/outlets.ts";
import type { ReportView } from "../report-view.ts";
import { noReason } from "./reasons.ts";

export function cashSummaryQuery(session: Session, { params }: ReportView) {
  return queryOptions({
    queryKey: [
      ...getGetCashSummaryReportQueryKey(params),
      outletScope(session),
    ],
    queryFn: params
      ? ({ signal }) => getCashSummaryReport(params, { signal })
      : skipToken,
    select: ({ result }) => result,
    staleTime: 60 * 1000,
  });
}

type CashRecords = {
  /** Of one page. */
  records: CashMovementReportRow[];
  /** Of all pages together. */
  total: number;
  /** False when the list is too long to look for the ones without a reason. */
  isComplete: boolean;
};

/**
 * One page of the records of a reason, the newest first. Those without a reason
 * are cut into pages here, because the API cannot be asked for them alone.
 */
export function cashRecordsQuery(
  session: Session,
  { params }: ReportView,
  reason: string,
  page: number,
) {
  const listParams = params && {
    ...params,
    ...(reason !== noReason && {
      // A newer API can have more of them than the types know.
      reason: reason as CashMovementReason,
      sort: "-createdAt",
      page,
      pageSize,
    }),
  };
  return queryOptions({
    queryKey: [
      ...getListCashMovementReportQueryKey(listParams),
      reason,
      outletScope(session),
    ],
    queryFn: listParams
      ? async ({ signal }): Promise<CashRecords> => {
          if (reason === noReason) {
            return readWithoutReason(listParams, signal);
          }
          const { result, meta } = await listCashMovementReport(listParams, {
            signal,
          });
          return { records: result, total: meta.total ?? 0, isComplete: true };
        }
      : skipToken,
    select: (list) =>
      reason === noReason
        ? {
            ...list,
            records: list.records.slice((page - 1) * pageSize, page * pageSize),
          }
        : list,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });
}

/** Every page of them. */
async function readWithoutReason(
  params: ListCashMovementReportParams,
  signal: AbortSignal,
): Promise<CashRecords> {
  const { rows, isComplete } = await readAllPages(
    (page) =>
      listCashMovementReport(
        // Newest first, a new record could move another one to the next page
        // during the read.
        { ...params, ...page, sort: "createdAt" },
        { signal },
      ),
    { needsAll: true, maxPages: 20 },
  );
  if (!isComplete) return { records: [], total: 0, isComplete };
  // A till that syncs during the read can push a record on to the next page,
  // where it comes a second time.
  const found = new Map(rows.map((row) => [row.movement.id, row]));
  const records = [...found.values()]
    .filter(({ movement }) => movement.reason === null)
    .reverse();
  return { records, total: records.length, isComplete };
}
