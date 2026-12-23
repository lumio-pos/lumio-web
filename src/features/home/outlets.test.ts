import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Outlet,
  SalesSummaryReport,
} from "../../lib/api/generated/model/index.valibot.ts";
import { createQueryClient } from "../../lib/query-client.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { outletsInView, outletsQuery, todayRange } from "./outlets.ts";

function outlet(id: string, changes: Partial<Outlet> = {}): Outlet {
  return {
    id,
    name: `Kopi Senja · ${id}`,
    address: null,
    phone: null,
    legalEntityId: null,
    timeZone: "Asia/Jakarta",
    businessDayCutoff: "00:00",
    businessDayEffectiveFrom: null,
    isActive: true,
    createdAt: "2026-12-01T02:00:00.000Z",
    updatedAt: "2026-12-01T02:00:00.000Z",
    ...changes,
  };
}

const noSales = {
  salesCount: 0,
  itemsAmount: 0,
  discountAmount: 0,
  taxAmount: 0,
  totalAmount: 0,
  salesExcludingTaxAmount: 0,
  refundAmount: 0,
  refundTaxAmount: 0,
};

/** A report with one row for each outlet and date. */
function report(
  dataAsOf: string,
  rows: [outletId: string, businessDate: string][] = [],
): SalesSummaryReport {
  return {
    businessDateFrom: "2026-12-11",
    businessDateTo: "2026-12-22",
    rows: rows.map(([outletId, businessDate]) => ({
      outletId,
      businessDate,
      totals: noSales,
    })),
    grandTotals: noSales,
    dataAsOf,
  };
}

/** Answers with one page of the outlets and keeps what each request asked. */
function answerOutlets(outlets: Outlet[]) {
  const asked: Record<string, string>[] = [];
  apiServer.use(
    http.get("/api/outlets", ({ request }) => {
      const params = Object.fromEntries(new URL(request.url).searchParams);
      asked.push(params);
      const pageSize = Number(params.pageSize);
      const start = (Number(params.page) - 1) * pageSize;
      return ok(outlets.slice(start, start + pageSize), {
        total: outlets.length,
      });
    }),
  );
  return asked;
}

const manyOutlets = (count: number) =>
  Array.from({ length: count }, (_, index) => outlet(`outlet-${index}`));

test("reads the outlets page after page, the archived ones too", async () => {
  const outlets = [...manyOutlets(400), outlet("tutup", { isActive: false })];
  const asked = answerOutlets(outlets);

  expect(await createQueryClient().fetchQuery(outletsQuery)).toEqual(outlets);
  expect(asked).toEqual([
    { page: "1", pageSize: "200" },
    { page: "2", pageSize: "200" },
    { page: "3", pageSize: "200" },
  ]);
});

test.each([0, 1, 200])("reads %i outlets with one request", async (count) => {
  const asked = answerOutlets(manyOutlets(count));

  expect(await createQueryClient().fetchQuery(outletsQuery)).toHaveLength(
    count,
  );
  expect(asked).toHaveLength(1);
});

test("a page that fails leaves no half list", async () => {
  answerOutlets(manyOutlets(201));
  apiServer.use(
    http.get("/api/outlets", ({ request }) =>
      request.url.includes("page=2") ? fail(403, "E-110011") : undefined,
    ),
  );
  const queryClient = createQueryClient();

  await expect(queryClient.fetchQuery(outletsQuery)).rejects.toThrow("403");
  expect(queryClient.getQueryData(outletsQuery.queryKey)).toBeUndefined();
});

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
