import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openReport } from "../../testing/open-report.ts";
import { bintaro, denpasar } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { salesReportFor, weekRows } from "../../testing/reports.ts";
import { salesRow, salesSummary } from "../../testing/sales.ts";

const findTable = () => screen.findByRole("table", { name: "Laporan" });

/** The texts of the rows, once the figures are there. */
async function findRows() {
  await screen.findByRole("rowheader", { name: /^Total/ });
  return screen
    .getAllByRole("rowheader")
    .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
}

const tileTexts = () =>
  screen
    .getAllByRole("term")
    .map((term) => [...(term.parentElement?.children ?? [])].map(textOf));

test("shows the sales of each business day, all outlets together", async () => {
  const { asked } = openReport("/reports");

  expect(await findRows()).toEqual([
    [
      "Min, 20 DesHari ini, masih berjalan",
      "186",
      "Rp 4.919.000",
      "Rp 131.000",
      "Rp 54.000",
      "Rp 447.200",
      "Rp 4.865.000",
    ],
    [
      "Sab, 19 Des",
      "201",
      "Rp 5.286.000",
      "Rp 148.000",
      "Rp 46.000",
      "Rp 480.500",
      "Rp 5.240.000",
    ],
    [
      "Jum, 18 Des",
      "154",
      "Rp 4.020.000",
      "Rp 105.000",
      "Rp 0",
      "Rp 365.500",
      "Rp 4.020.000",
    ],
    [
      "Kam, 17 Des",
      "127",
      "Rp 3.328.000",
      "Rp 80.000",
      "Rp 18.000",
      "Rp 302.500",
      "Rp 3.310.000",
    ],
    [
      "Rab, 16 Des",
      "136",
      "Rp 3.550.000",
      "Rp 92.000",
      "Rp 0",
      "Rp 322.700",
      "Rp 3.550.000",
    ],
    [
      "Sel, 15 Des",
      "122",
      "Rp 3.212.000",
      "Rp 74.000",
      "Rp 32.000",
      "Rp 292.000",
      "Rp 3.180.000",
    ],
    [
      "Sen, 14 Des",
      "131",
      "Rp 3.420.000",
      "Rp 86.000",
      "Rp 0",
      "Rp 310.900",
      "Rp 3.420.000",
    ],
    [
      "Total 7 hari",
      "1.057",
      "Rp 27.735.000",
      "Rp 716.000",
      "Rp 150.000",
      "Rp 2.521.300",
      "Rp 27.585.000",
    ],
  ]);
  expect(tileTexts()).toEqual([
    [
      "Penjualan bersih",
      "Rp 27.585.000",
      "Kotor Rp 27.735.000, refund Rp 150.000",
    ],
    ["Transaksi", "1.057", "Rata-rata Rp 26.097 per transaksi"],
    ["Diskon", "Rp 716.000", "Dari 7 hari"],
    ["PBJT", "Rp 2.521.300", "Sudah termasuk di penjualan kotor"],
  ]);
  expect(
    screen.getByText("Data per 14.32 WIB · hari ini masih berjalan"),
  ).toBeInTheDocument();
  expect(document.title).toBe("Laporan · Lumio");
  expect(asked.filter((address) => address.includes("/reports/"))).toEqual([
    "/api/reports/sales-summary?businessDateFrom=2026-12-14&businessDateTo=2026-12-20",
  ]);
});

test("the total is the one of the API", async () => {
  openReport("/reports?from=2026-12-01&to=2026-12-01");
  apiServer.use(
    http.get("/api/reports/sales-summary", () =>
      ok(
        salesSummary({
          businessDateFrom: "2026-12-01",
          businessDateTo: "2026-12-01",
          rows: [salesRow(bintaro, "2026-12-01", { totalAmount: 1 })],
          grandTotals: salesRow(bintaro, "", {
            salesCount: 3,
            totalAmount: 90_000,
          }).totals,
        }),
      ),
    ),
  );

  expect((await findRows()).at(-1)).toEqual([
    "Total 1 hari",
    "3",
    "Rp 90.000",
    "Rp 0",
    "Rp 0",
    "Rp 0",
    "Rp 90.000",
  ]);
  expect(tileTexts()[0]).toEqual([
    "Penjualan bersih",
    "Rp 90.000",
    "Kotor Rp 90.000, refund Rp 0",
  ]);
});

test("a date without a sale has a line of zeros, one with only a refund is below zero", async () => {
  openReport(`/reports?outletId=${denpasar.id}&from=2026-12-14&to=2026-12-15`, {
    sales: [salesRow(denpasar, "2026-12-14", { refundAmount: 32_000 })],
  });

  expect(await findRows()).toEqual([
    ["Sel, 15 Des", "0", "Rp 0", "Rp 0", "Rp 0", "Rp 0", "Rp 0"],
    ["Sen, 14 Des", "0", "Rp 0", "Rp 0", "Rp 32.000", "Rp 0", "−Rp 32.000"],
    ["Total 2 hari", "0", "Rp 0", "Rp 0", "Rp 32.000", "Rp 0", "−Rp 32.000"],
  ]);
  expect(tileTexts().slice(0, 2)).toEqual([
    ["Penjualan bersih", "−Rp 32.000", "Kotor Rp 0, refund Rp 32.000"],
    ["Transaksi", "0", "Rata-rata Rp 0 per transaksi"],
  ]);
});

test("a range that ended before today is final", async () => {
  openReport("/reports?from=2026-12-14&to=2026-12-19");

  await findRows();

  expect(screen.getByText("Data per 14.32 WIB")).toBeInTheDocument();
  expect(screen.queryByText(/masih berjalan/)).not.toBeInTheDocument();
});

test.each([
  {
    timeZone: "Asia/Jakarta",
    time: "Data per 23.30 WIB · hari ini masih berjalan",
  },
  {
    timeZone: "Europe/Amsterdam",
    time: "Data per 17.30 GMT+1 · hari ini masih berjalan",
  },
])(
  "while the outlets are on two dates, both are today, also in $timeZone",
  async ({ timeZone, time }) => {
    const { asked } = openReport("/reports", {
      // In Denpasar the 21st has begun half an hour ago.
      time: new Date("2026-12-20T16:30:00.000Z"),
      timeZone,
    });

    const rows = await findRows();

    expect(rows.map(([name]) => name)).toEqual([
      "Sen, 21 DesHari ini, masih berjalan",
      "Min, 20 DesHari ini, masih berjalan",
      "Sab, 19 Des",
      "Jum, 18 Des",
      "Kam, 17 Des",
      "Rab, 16 Des",
      "Sel, 15 Des",
      "Sen, 14 Des",
      "Total 8 hari",
    ]);
    expect(screen.getByText(time)).toBeInTheDocument();
    expect(asked).toContain(
      "/api/reports/sales-summary?businessDateFrom=2026-12-14&businessDateTo=2026-12-21",
    );
  },
);

test("one outlet is shown in its own time and on its own date", async () => {
  openReport(`/reports?outletId=${denpasar.id}`, {
    time: new Date("2026-12-20T16:30:00.000Z"),
  });

  const rows = await findRows();

  expect(rows.map(([name]) => name).slice(0, 2)).toEqual([
    "Sen, 21 DesHari ini, masih berjalan",
    "Min, 20 Des",
  ]);
  expect(
    screen.getByText("Data per 00.30 WITA · hari ini masih berjalan"),
  ).toBeInTheDocument();
});

test.each([
  {
    of: "one outlet",
    url: `/reports?outletId=${bintaro.id}`,
    hint: /tablet kasir di outlet ini sudah sinkron/,
  },
  {
    of: "all outlets",
    url: "/reports",
    hint: /tablet kasir di outletmu sudah sinkron/,
  },
])(
  "without a sale in $of the table says so and leads to the dates",
  async ({ url, hint }) => {
    const { user } = openReport(url, { sales: [] });

    const table = within(await findTable());
    expect(
      await table.findByRole("heading", {
        name: "Belum ada penjualan di rentang ini",
      }),
    ).toBeInTheDocument();
    expect(table.getByText(hint)).toBeInTheDocument();
    expect(table.getAllByRole("columnheader")).toHaveLength(7);
    expect(table.queryByRole("rowheader")).not.toBeInTheDocument();
    expect(screen.queryByRole("term")).not.toBeInTheDocument();

    await user.click(table.getByRole("button", { name: "Ubah tanggal" }));
    const dates = await screen.findByRole("dialog", { name: "Tanggal" });
    await user.keyboard("{Escape}");

    expect(dates).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /14–20 Des 2026/ }),
      ).toHaveFocus(),
    );
  },
);

test("today is the one of the server when the browser is a day ahead", async () => {
  openReport("/reports?from=2026-12-19&to=2026-12-20", {
    time: new Date("2026-12-21T07:32:00.000Z"),
  });
  apiServer.use(
    http.get("/api/reports/sales-summary", ({ request }) =>
      ok(salesReportFor(new URL(request.url))),
    ),
  );

  const [[sunday]] = await findRows();

  expect(sunday).toBe("Min, 20 DesHari ini, masih berjalan");
});

test("another range shows no figure of the one before", async () => {
  const { user, router } = openReport("/reports");
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/reports/sales-summary", async () => {
      await released;
      return ok(salesSummary({ rows: weekRows }));
    }),
  );

  await user.click(screen.getByRole("button", { name: /14–20 Des 2026/ }));
  await user.click(await screen.findByRole("button", { name: "Kemarin" }));

  await waitFor(() =>
    expect(screen.queryByText("Rp 27.735.000")).not.toBeInTheDocument(),
  );
  expect(router.state.location.search).toEqual({
    from: "2026-12-19",
    to: "2026-12-19",
  });
  expect(await findTable()).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText(/^Data per/)).not.toBeInTheDocument();
  expect(screen.getByText("Memuat")).toBeInTheDocument();
  release();
  await findRows();
});

test("money that only passes through stands beside the sales", async () => {
  openReport("/reports?from=2026-12-19&to=2026-12-20", {
    sales: [
      salesRow(bintaro, "2026-12-19", {
        salesCount: 2,
        totalAmount: 5_000,
        passThroughAmount: 200_000,
      }),
      salesRow(denpasar, "2026-12-19", { passThroughAmount: 100_000 }),
      salesRow(bintaro, "2026-12-20", { passThroughAmount: -50_000 }),
    ],
  });

  const rows = await findRows();

  expect(screen.getAllByRole("columnheader").at(-1)).toHaveTextContent(
    "Uang titipan",
  );
  // The net sales, then what is in none of them.
  expect(rows.map((cells) => cells.slice(-2))).toEqual([
    ["Rp 0", "−Rp 50.000"],
    ["Rp 5.000", "Rp 300.000"],
    ["Rp 5.000", "Rp 250.000"],
  ]);
  expect(tileTexts().at(-1)).toEqual([
    "Uang titipan",
    "Rp 250.000",
    "Hanya lewat di toko, tidak termasuk penjualan",
  ]);
});

test("a shop without services sees nothing of money that passes through", async () => {
  openReport("/reports");

  await findRows();

  expect(screen.queryByText(/titipan/i)).not.toBeInTheDocument();
});

const costed = salesRow(bintaro, "2026-12-19", {
  totalAmount: 11_000,
  taxAmount: 1_000,
  costAmount: "4000.5",
  grossProfitAmount: "5999.5",
  uncostedAmount: 0,
});
const withCosts = "/reports?from=2026-12-18&to=2026-12-19";

test("shows the cost and the gross profit of each day", async () => {
  openReport(withCosts, { sales: [costed] });

  const rows = await findRows();

  expect(screen.getAllByRole("columnheader").slice(-3).map(textOf)).toEqual([
    "Penjualan bersih",
    "Modal barang",
    "Laba kotor",
  ]);
  expect(rows.map((cells) => cells.slice(-3))).toEqual([
    ["Rp 11.000", "Rp 4.000", "Rp 6.000"],
    ["Rp 0", "Rp 0", "Rp 0"],
    ["Rp 11.000", "Rp 4.000", "Rp 6.000"],
  ]);
  expect(tileTexts().at(-1)).toEqual([
    "Laba kotor",
    "Rp 6.000",
    "Tanpa PBJT, modal barang Rp 4.000",
  ]);
});

test("sales without a known cost stand apart from the profit", async () => {
  openReport(withCosts, {
    sales: [
      costed,
      salesRow(bintaro, "2026-12-18", {
        totalAmount: 50_000,
        costAmount: "0",
        grossProfitAmount: "0",
        uncostedAmount: 50_000,
      }),
    ],
  });

  const rows = await findRows();

  expect(rows.map((cells) => cells.slice(-3))).toEqual([
    ["Rp 0", "Rp 4.000", "Rp 6.000"],
    ["Rp 50.000", "Rp 0", "Rp 0"],
    ["Rp 50.000", "Rp 4.000", "Rp 6.000"],
  ]);
  expect(
    screen.getByRole("columnheader", { name: "Tanpa data modal" }),
  ).toBeInTheDocument();
  expect(tileTexts().at(-1)).toEqual([
    "Laba kotor",
    "Rp 6.000",
    "Belum lengkap: penjualan Rp 50.000 tanpa data modal",
  ]);
});

test("a role that does not see costs sees no profit", async () => {
  // The API leaves the figures out, as the rows of the design do.
  openReport("/reports", { user: { permissions: without("costs.view") } });

  await findRows();

  expect(screen.queryByText(/modal|laba/i)).not.toBeInTheDocument();
});

test.each([
  { of: "only a refund", amounts: [-50_000] },
  { of: "two days that cancel each other out", amounts: [50_000, -50_000] },
])(
  "$of without a known cost makes the profit incomplete",
  async ({ amounts }) => {
    openReport(withCosts, {
      sales: amounts.map((uncostedAmount, index) =>
        salesRow(bintaro, `2026-12-1${8 + index}`, {
          costAmount: "0",
          grossProfitAmount: "0",
          uncostedAmount,
        }),
      ),
    });

    await findRows();

    expect(tileTexts().at(-1)).toEqual([
      "Laba kotor",
      "Rp 0",
      "Belum lengkap: ada transaksi tanpa data modal",
    ]);
    expect(
      screen.getByRole("columnheader", { name: "Tanpa data modal" }),
    ).toBeInTheDocument();
  },
);
