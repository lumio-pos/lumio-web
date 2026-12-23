import { expect, test } from "vitest";
import type { SalesSummaryReport } from "../../lib/api/generated/model/index.valibot.ts";
import { outlet } from "../../testing/outlets.ts";
import { salesRow, salesSummary } from "../../testing/sales.ts";
import { outletsInView, todayRange } from "./outlets.ts";

/** A report with one row for each outlet and date. */
function report(
  dataAsOf: string,
  rows: [outletId: string, businessDate: string][] = [],
): SalesSummaryReport {
  return salesSummary({
    rows: rows.map(([id, businessDate]) => salesRow({ id }, businessDate, {})),
    dataAsOf,
  });
}

// 14:32 in Jakarta.
const afternoon = new Date("2026-12-20T07:32:00.000Z");

test("shows every active outlet on its own business date", () => {
  // Half past midnight in Jakarta.
  const now = new Date("2026-12-20T17:30:00.000Z");
  const outlets = [
    outlet("Bintaro"),
    outlet("Denpasar", { timeZone: "Asia/Makassar" }),
    outlet("Kemang", { businessDayCutoff: "04:00" }),
  ];

  const inView = outletsInView(outlets, {
    outletId: undefined,
    report: undefined,
    now,
  });

  expect(inView).toEqual([
    {
      id: "Bintaro",
      name: "Kopi Senja · Bintaro",
      timeZone: "Asia/Jakarta",
      today: "2026-12-21",
    },
    {
      id: "Denpasar",
      name: "Kopi Senja · Denpasar",
      timeZone: "Asia/Makassar",
      today: "2026-12-21",
    },
    {
      id: "Kemang",
      name: "Kopi Senja · Kemang",
      timeZone: "Asia/Jakarta",
      today: "2026-12-20",
    },
  ]);
  expect(todayRange(inView)).toEqual({ from: "2026-12-20", to: "2026-12-21" });
});

test("goes by the clock of the server when the browser has another day", () => {
  const [bintaro] = outletsInView([outlet("Bintaro")], {
    outletId: undefined,
    report: report("2026-12-20T07:32:00.000Z"),
    now: new Date("2026-12-24T07:32:00.000Z"),
  });

  expect(bintaro.today).toBe("2026-12-20");
});

test("shows an archived outlet only while it has a row on its own today", () => {
  const archived = { isActive: false, timeZone: "Asia/Jayapura" } as const;
  const outlets = [
    outlet("Bintaro"),
    outlet("Jayapura", archived),
    outlet("Sentani", archived),
    outlet("Abepura", archived),
  ];
  const idsAt = (dataAsOf: string) =>
    outletsInView(outlets, {
      outletId: undefined,
      report: report(dataAsOf, [
        ["Jayapura", "2026-12-20"],
        ["Sentani", "2026-12-19"],
        ["Bintaro", "2026-12-20"],
      ]),
      now: afternoon,
    }).map(({ id }) => id);

  expect(idsAt("2026-12-20T14:59:00.000Z")).toEqual(["Bintaro", "Jayapura"]);
  // The next day has started in Jayapura and not yet in Jakarta.
  expect(idsAt("2026-12-20T15:00:00.000Z")).toEqual(["Bintaro"]);
});

test.each([
  ["an active outlet", "Kemang", ["Kemang"]],
  ["no outlet", undefined, ["Bintaro", "Kemang", "Sudirman"]],
  ["an archived outlet", "Sudirman", ["Bintaro", "Kemang", "Sudirman"]],
  ["an unknown outlet", "Senayan", ["Bintaro", "Kemang", "Sudirman"]],
])("with %s chosen", (_choice, outletId, ids) => {
  const outlets = [
    outlet("Bintaro"),
    outlet("Kemang"),
    outlet("Sudirman", { isActive: false }),
  ];

  const inView = outletsInView(outlets, {
    outletId,
    report: report("2026-12-20T07:32:00.000Z", [["Sudirman", "2026-12-20"]]),
    now: afternoon,
  });

  expect(inView.map(({ id }) => id)).toEqual(ids);
});
