import { screen } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Permission,
  ProfitRow,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { openReport } from "../../../testing/open-report.ts";
import { bintaro } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { profitReportFor, profitRow } from "../../../testing/profit.ts";

type Changes = Parameters<typeof openReport>[1] & {
  path?: string;
  rows?: ProfitRow[];
};

function openProfit(
  search = "?from=2026-12-18&to=2026-12-20",
  { path = "/reports/profit", rows, ...answers }: Changes = {},
) {
  const page = openReport(path + search, answers);
  apiServer.use(
    http.get("/api/reports/profit", ({ request }) =>
      ok(profitReportFor(new URL(request.url), rows)),
    ),
  );
  return page;
}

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
const headers = () => screen.getAllByRole("columnheader").map(textOf);
const incomplete = () => screen.queryByText("Laba belum lengkap");

test("shows the profit of each day: sales less goods, drawer and entered costs", async () => {
  const { asked } = openProfit();

  expect(await findRows()).toEqual([
    [
      "Min, 20 DesHari ini, masih berjalan",
      "Rp 4.420.000",
      "Rp 1.768.000",
      "Rp 2.652.000",
      "Rp 40.000",
      "Rp 350.000",
      "Rp 2.262.000",
    ],
    [
      "Sab, 19 Des",
      "Rp 4.760.000",
      "Rp 1.904.000",
      "Rp 2.856.000",
      "Rp 85.000",
      "Rp 0",
      "Rp 2.771.000",
    ],
    [
      "Jum, 18 Des",
      "Rp 3.650.000",
      "Rp 1.460.000",
      "Rp 2.190.000",
      "Rp 0",
      "Rp 4.500.000",
      "−Rp 2.310.000",
    ],
    [
      "Total 3 hari",
      "Rp 12.830.000",
      "Rp 5.132.001",
      "Rp 7.697.999",
      "Rp 125.000",
      "Rp 4.850.000",
      "Rp 2.722.999",
    ],
  ]);
  expect(headers()).toEqual([
    "Hari bisnis",
    "Penjualan tanpa PBJT",
    "Modal barang",
    "Laba kotor",
    "Biaya dari laci",
    "Biaya toko",
    "Laba bersih",
  ]);
  expect(tileTexts()).toEqual([
    ["Penjualan tanpa PBJT", "Rp 12.830.000", "Setelah diskon dan refund"],
    ["Laba kotor", "Rp 7.697.999", "Modal barang Rp 5.132.001"],
    ["Biaya", "Rp 4.975.000", "Dari laci Rp 125.000, biaya toko Rp 4.850.000"],
    ["Laba bersih", "Rp 2.722.999", "Laba kotor dikurangi biaya"],
  ]);
  expect(incomplete()).not.toBeInTheDocument();
  expect(
    screen.getByText("Data per 14.32 WIB · hari ini masih berjalan"),
  ).toBeInTheDocument();
  expect(asked.filter((address) => address.includes("/reports/"))).toEqual([
    "/api/reports/profit?businessDateFrom=2026-12-18&businessDateTo=2026-12-20",
  ]);
});

test("a sale without a known cost stands apart and is no profit", async () => {
  openProfit("?from=2026-12-20&to=2026-12-20", {
    rows: [
      profitRow("2026-12-20", {
        netSalesExcludingTaxAmount: 1_000_000,
        uncostedAmount: 250_000,
        costAmount: "300000",
      }),
    ],
  });

  const [day] = await findRows();
  expect(headers()[2]).toBe("Tanpa data modal");
  expect(day.slice(1, 5)).toEqual([
    "Rp 1.000.000",
    "Rp 250.000",
    "Rp 300.000",
    "Rp 450.000",
  ]);
  expect(incomplete()).toBeInTheDocument();
  expect(
    screen.getByText(/^Ada penjualan Rp\s250\.000 yang modalnya/),
  ).toBeInTheDocument();
  expect(tileTexts()[3]).toEqual([
    "Laba bersih",
    "Rp 450.000",
    "Belum lengkap: penjualan Rp 250.000 tanpa data modal",
  ]);
});

test.each([
  ["zero", -250_000],
  ["less", -400_000],
])(
  "a total of %s without a known cost is incomplete too",
  async (_, refunded) => {
    openProfit(undefined, {
      rows: [
        profitRow("2026-12-19", {
          netSalesExcludingTaxAmount: 1_000_000,
          uncostedAmount: 250_000,
          costAmount: "300000",
        }),
        profitRow("2026-12-20", {
          netSalesExcludingTaxAmount: refunded,
          uncostedAmount: refunded,
        }),
      ],
    });
    await findRows();

    expect(headers()[2]).toBe("Tanpa data modal");
    expect(incomplete()).toBeInTheDocument();
    expect(
      screen.getByText(/^Ada transaksi yang modalnya tidak diketahui\./),
    ).toBeInTheDocument();
    expect(tileTexts()[3]).toEqual([
      "Laba bersih",
      "Rp 450.000",
      "Belum lengkap: ada transaksi tanpa data modal",
    ]);
  },
);

const businessNote = () =>
  screen.queryByText(/Biaya untuk seluruh usaha hanya dihitung/);

test("the profit of one outlet says that it lacks the costs of the business", async () => {
  openProfit(`?outletId=${bintaro.id}`);
  await findRows();

  expect(businessNote()).toBeInTheDocument();
});

test.each([
  { of: "all outlets", search: "", hasAllOutlets: true },
  {
    of: "a person of some outlets",
    search: `?outletId=${bintaro.id}`,
    hasAllOutlets: false,
  },
])("the profit of $of does not", async ({ search, hasAllOutlets }) => {
  openProfit(search, { user: { hasAllOutlets } });
  await findRows();

  expect(businessNote()).not.toBeInTheDocument();
});

test("without a sale or a cost the table says so", async () => {
  openProfit(undefined, { rows: [] });

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada penjualan di rentang ini",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("term")).not.toBeInTheDocument();
});

test("a report that does not come can be asked for again", async () => {
  const { user } = openProfit();
  apiServer.use(
    http.get("/api/reports/profit", () => fail(400, "E-100008"), {
      once: true,
    }),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Laporan laba belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  await findRows();
});

test.each<Permission>(["reports.view", "costs.view", "expenses.manage"])(
  "a role without %s sees neither the tab nor the page",
  async (missing) => {
    const { asked, untilIdle } = openProfit("", {
      user: { permissions: without(missing) },
    });

    expect(
      await screen.findByRole("heading", { name: /tidak punya akses/ }),
    ).toBeInTheDocument();
    await untilIdle();
    expect(asked.join()).not.toContain("/reports/profit");
  },
);

test("the tab leads to the page with all three permissions", async () => {
  const { user, router } = openProfit("", { path: "/reports" });

  await user.click(await screen.findByRole("link", { name: "Laba" }));

  await findRows();
  expect(router.state.location.pathname).toBe("/reports/profit");
});
