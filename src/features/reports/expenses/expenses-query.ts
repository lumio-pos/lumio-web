import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { pageSize } from "../../../components/ui/pagination/pagination.tsx";
import {
  getListExpensesQueryKey,
  listExpenses,
} from "../../../lib/api/generated/endpoints.ts";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../../lib/outlets.ts";
import type { ReportView } from "../report-view.ts";

/** One page of the entered costs, the latest date first. */
export function expensesQuery(
  session: Session,
  { params: scope }: ReportView,
  page: number,
) {
  const params = scope && { ...scope, page, pageSize };
  return queryOptions({
    queryKey: [...getListExpensesQueryKey(params), outletScope(session)],
    queryFn: params
      ? async ({ signal }) => {
          const { result, meta } = await listExpenses(params, { signal });
          return { rows: result, total: meta.total ?? 0 };
        }
      : skipToken,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}
