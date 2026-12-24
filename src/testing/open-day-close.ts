import { http } from "msw";
import type {
  DayCloseReport,
  ShiftReport,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import {
  dayClose,
  nonCashPaymentsFor,
  shiftReport,
  summariesFor,
} from "./day-close.ts";
import { device } from "./devices.ts";
import { openReport } from "./open-report.ts";
import { bintaro } from "./outlets.ts";

type Answers = Parameters<typeof openReport>[1] & {
  day?: DayCloseReport;
  shift?: ShiftReport;
};

const dayReports = "/api/outlets/:outletId/day-close-reports";

/**
 * Opens a page of the business days with the data that the design draws, with
 * the changes of the test.
 */
export function openDayClose(
  url: string,
  { day = dayClose(), shift = shiftReport(), ...answers }: Answers = {},
) {
  apiServer.use(
    http.get(dayReports, ({ request }) => {
      const days = summariesFor(new URL(request.url));
      return ok(days, { total: days.length });
    }),
    http.get(`${dayReports}/:businessDate`, () => ok(day)),
    http.get(`${dayReports}/:businessDate/non-cash-payments`, ({ request }) => {
      const payments = nonCashPaymentsFor(new URL(request.url));
      return ok(payments, { total: payments.length });
    }),
    http.get("/api/shifts/:shiftId/report", () => ok(shift)),
    http.get("/api/devices/:deviceId", () =>
      ok(device(bintaro, { lastSyncAt: "2026-12-19T14:40:00.000Z" })),
    ),
  );
  return openReport(url, answers);
}
