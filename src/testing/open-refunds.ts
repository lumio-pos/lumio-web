import { http } from "msw";
import type { RefundSummary } from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { openReport } from "./open-report.ts";
import { refundsFor } from "./refunds.ts";

type Answers = NonNullable<Parameters<typeof openReport>[1]> & {
  refunds?: RefundSummary[];
};

/** Opens the list of refunds. The API filters them as the page asks. */
export function openRefunds(
  url: string,
  { refunds, ...answers }: Answers = {},
) {
  apiServer.use(
    http.get("/api/refunds", ({ request }) => {
      const { rows, meta } = refundsFor(new URL(request.url), refunds);
      return ok(rows, meta);
    }),
  );
  return openReport(url, answers);
}
