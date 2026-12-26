import { http } from "msw";
import type { CashMovementReportRow } from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { cashRecordsFor, cashSummaryFor } from "./cash.ts";
import { openReport } from "./open-report.ts";

type Answers = NonNullable<Parameters<typeof openReport>[1]> & {
  records?: CashMovementReportRow[];
};

/** Opens the page Kas. The API adds up and filters the records as asked. */
export function openCash(url: string, { records, ...answers }: Answers = {}) {
  apiServer.use(
    http.get("/api/reports/cash-summary", ({ request }) =>
      ok(cashSummaryFor(new URL(request.url), records)),
    ),
    http.get("/api/reports/cash-movements", ({ request }) => {
      const { rows, total } = cashRecordsFor(new URL(request.url), records);
      return ok(rows, { total });
    }),
  );
  return openReport(url, answers);
}
