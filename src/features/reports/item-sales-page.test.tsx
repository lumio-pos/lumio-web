import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { addDays } from "../../lib/business-date.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import { itemSales } from "../../testing/home.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openReport } from "../../testing/open-report.ts";
import { bintaro, denpasar, kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";

const totalsIn = (asked: string[]) =>
  asked.filter((address) => address.startsWith("/api/reports/item-sales/"));
const daysIn = (asked: string[]) =>
  asked.filter((address) => address.startsWith("/api/reports/item-sales?"));

/** The texts of the rows, once the products are there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}

test("shows what each product sold, the highest first", async () => {
  const { asked, untilIdle } = openReport("/reports/items");

  expect(await findRows()).toEqual([
    [
      "Es Kopi Susu Gula Aren",
      "412",
      "Rp 9.064.000",
      "Rp 228.000",
      "Rp 8.836.000",
    ],
    ["Americano", "246", "Rp 4.428.000", "Rp 112.000", "Rp 4.316.000"],
    [
      "Nasi Goreng Kampung Telur Mata Sapi",
      "131",
      "Rp 4.192.000",
      "Rp 96.000",
      "Rp 4.096.000",
    ],
    [
      "Croissant Cokelat Almond dengan Taburan Gula Halus",
      "118",
      "Rp 3.304.000",
      "Rp 84.000",
      "Rp 3.220.000",
    ],
    ["Es Teh Leci", "97", "Rp 1.940.000", "Rp 42.000", "Rp 1.898.000"],
    ["Teh Botol Sosro 450 ml", "153", "Rp 1.224.000", "Rp 0", "Rp 1.224.000"],
    [
      "Roti Bakar Cokelat Keju",
      "52",
      "Rp 1.144.000",
      "Rp 30.000",
      "Rp 1.114.000",
    ],
    ["Aqua 600 ml", "178", "Rp 1.068.000", "Rp 0", "Rp 1.068.000"],
  ]);
  expect(
    screen.getByRole("columnheader", { name: "Penjualan" }),
  ).toHaveAttribute("aria-sort", "descending");
  expect(
    screen.getByText("Data per 14.32 WIB · nama produk sesuai saat terjual"),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Menampilkan 1–8 dari 8 produk · harga sesuai yang tercatat di kasir, refund belum dikurangi",
    ),
  ).toBeInTheDocument();
  await untilIdle();
  expect(totalsIn(asked)).toEqual([
    "/api/reports/item-sales/totals?businessDateFrom=2026-12-14&businessDateTo=2026-12-20&page=1&pageSize=200&sort=passThroughAmount",
  ]);
  // No money passed through, so nobody needs the days.
  expect(daysIn(asked)).toEqual([]);
});

test("the tab takes the outlet and the dates along, and not the page", async () => {
  const { user, router } = openReport(
    `/reports?outletId=${kemang.id}&from=2026-12-20&to=2026-12-20`,
  );

  await user.click(await screen.findByRole("link", { name: "Per produk" }));

  expect((await findRows()).map(([name]) => name)).toEqual([
    "Es Kopi Susu Gula Aren",
    "Americano",
  ]);
  expect(router.state.location.search).toEqual({
    outletId: kemang.id,
    from: "2026-12-20",
    to: "2026-12-20",
  });
  expect(screen.getByRole("link", { name: "Per produk" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByRole("link", { name: "Penjualan" })).not.toHaveAttribute(
    "aria-current",
  );
});

test("fifty products stand on a page, and another range starts at the first", async () => {
  const items = Array.from({ length: 120 }, (_, index) =>
    itemSales(bintaro, `Produk ${index + 1}`, 1, 1_000_000 - index),
  );
  const { user, router, asked } = openReport("/reports/items?page=2", {
    items,
  });

  expect((await findRows()).map(([name]) => name).slice(0, 2)).toEqual([
    "Produk 51",
    "Produk 52",
  ]);
  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
  expect(
    await screen.findByText(/^Menampilkan 101–120 dari 120 produk/),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({ page: 3 });
  expect(await findRows()).toHaveLength(20);
  expect(totalsIn(asked)).toHaveLength(1);

  await user.click(screen.getByRole("button", { name: /Tanggal$/ }));
  await user.click(await screen.findByRole("button", { name: "Hari ini" }));

  await waitFor(() =>
    expect(router.state.location.search).toEqual({
      from: "2026-12-20",
      to: "2026-12-20",
    }),
  );
  expect((await findRows())[0][0]).toBe("Produk 1");
});

test("a page after the last one gives way to the last one", async () => {
  const { router } = openReport("/reports/items?page=9");

  expect(await findRows()).toHaveLength(8);
  expect(router.state.location.search).toEqual({});
});

test("46 products in 4 outlets show their totals of 93 days", async () => {
  const dates = Array.from({ length: 93 }, (_, day) =>
    addDays("2026-09-19", day),
  );
  const items = dates.flatMap((businessDate) =>
    [bintaro, denpasar, kemang, sudirman].flatMap((outlet) =>
      Array.from({ length: 46 }, (_, index) =>
        itemSales(outlet, `Produk ${index + 1}`, 1, 1_000 * (index + 1), {
          businessDate,
          // The first is a service.
          passThroughAmount: index === 0 ? 10_000 : 0,
        }),
      ),
    ),
  );
  const { asked, user } = openReport(
    "/reports/items?from=2026-09-19&to=2026-12-20",
    { items },
  );

  const rows = await findRows();
  expect(rows).toHaveLength(46);
  expect(rows[0]).toEqual([
    "Produk 46",
    "372",
    "Rp 17.112.000",
    "Rp 0",
    "Rp 17.112.000",
    "Rp 0",
  ]);
  expect(rows[45].at(-1)).toBe("Rp 3.720.000");
  expect(totalsIn(asked)).toHaveLength(1);

  // Only the days are too many, and only their card says so.
  const card = within(
    screen.getAllByRole("region", { name: "Uang titipan per hari" })[0],
  );
  expect(
    await card.findByRole("heading", { name: "Rentang ini terlalu besar" }),
  ).toBeInTheDocument();
  expect(daysIn(asked)).toHaveLength(1);
  expect(screen.getAllByRole("rowheader")).toHaveLength(46);
  expect(screen.getByRole("button", { name: "Unduh CSV" })).toBeEnabled();
  expect(screen.getByText(/^Data per/)).toBeInTheDocument();

  await user.click(card.getByRole("button", { name: "Ubah tanggal" }));
  expect(
    await screen.findByRole("dialog", { name: "Tanggal" }),
  ).toBeInTheDocument();
});

test("the days of the services can be asked for again, and the products stay", async () => {
  const { user } = openReport("/reports/items", { items: services });
  let isBroken = true;
  apiServer.use(
    http.get("/api/reports/item-sales", () =>
      isBroken ? fail(400, "E-100008") : undefined,
    ),
  );
  const card = within(
    await screen.findByRole("region", { name: "Uang titipan per hari" }),
  );
  expect(
    await card.findByText("Uang titipan per hari belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(await findRows()).toHaveLength(2);

  isBroken = false;
  await user.click(card.getByRole("button", { name: "Coba lagi" }));

  expect(await card.findAllByRole("rowheader")).toHaveLength(2);
  expect(
    screen.getByRole("heading", { name: "Uang titipan per hari" }),
  ).toHaveFocus();
});

/** So many lines, each of a product of its own and higher than the last. */
const lines = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    itemSales(bintaro, `Produk ${index + 1}`, 1, index + 1),
  );

test("4,000 products are all read before the products get their place", async () => {
  const { asked } = openReport("/reports/items", { items: lines(4_000) });

  const rows = await screen.findAllByRole("rowheader", {}, { timeout: 20_000 });

  expect(rows[0]).toHaveTextContent("Produk 4000");
  expect(totalsIn(asked)).toHaveLength(20);
}, 30_000);

test.each([
  {
    of: "all outlets",
    outletId: "",
    user: {},
    hint: "Pilih satu outlet atau tanggal yang lebih pendek, atau unduh CSV.",
  },
  {
    of: "one outlet",
    outletId: bintaro.id,
    user: {},
    hint: "Pilih tanggal yang lebih pendek, atau unduh CSV.",
  },
  {
    of: "all outlets for a role without the file",
    outletId: "",
    user: { permissions: without("reports.export") },
    hint: "Pilih satu outlet atau tanggal yang lebih pendek.",
  },
])(
  "more than 4,000 products of $of are never ranked",
  async ({ outletId, user: person, hint }) => {
    const { user, asked, untilIdle } = openReport(
      `/reports/items?outletId=${outletId}`,
      { items: lines(4_001), user: person },
    );

    const table = within(await screen.findByRole("table"));
    expect(
      await table.findByRole("heading", { name: "Rentang ini terlalu besar" }),
    ).toBeInTheDocument();
    expect(table.getByText(hint)).toBeInTheDocument();
    await untilIdle();
    expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Menampilkan/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Data per/)).not.toBeInTheDocument();
    expect(totalsIn(asked)).toHaveLength(1);
    // The file has every line.
    expect(screen.queryAllByRole("button", { name: "Unduh CSV" })).toHaveLength(
      hint.includes("CSV") ? 1 : 0,
    );

    await user.click(table.getByRole("button", { name: "Ubah tanggal" }));
    expect(
      await screen.findByRole("dialog", { name: "Tanggal" }),
    ).toBeInTheDocument();
  },
);

test("a day that has not begun for a slow clock is shown all the same", async () => {
  const { asked } = openReport("/reports/items?from=2026-12-21&to=2026-12-21", {
    items: [
      itemSales(bintaro, "Americano", 3, 54_000, {
        businessDate: "2026-12-21",
      }),
    ],
  });

  const [[name]] = await findRows();

  expect(name).toBe("Americano");
  expect(totalsIn(asked)[0]).toContain(
    "businessDateFrom=2026-12-21&businessDateTo=2026-12-21",
  );
  expect(
    screen.getByRole("button", { name: /^Sen, 21 Des 2026/ }),
  ).toBeInTheDocument();
});

test("a range without a sale says so", async () => {
  openReport(`/reports/items?outletId=${denpasar.id}`, { items: [] });

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada penjualan di rentang ini",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/tablet kasir di outlet ini sudah sinkron/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/^Menampilkan/)).not.toBeInTheDocument();
});

test("when a later page of products fails, no product is shown", async () => {
  let isBroken = true;
  const { user } = openReport("/reports/items", { items: lines(300) });
  apiServer.use(
    http.get("/api/reports/item-sales/totals", ({ request }) =>
      isBroken && request.url.includes("page=2")
        ? fail(400, "E-100008")
        : undefined,
    ),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Laporan produk belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect((await findRows())[0][0]).toBe("Produk 300");
});

test("a product without a name says so", async () => {
  openReport("/reports/items", { items: [itemSales(bintaro, "", 1, 5_000)] });

  expect((await findRows())[0]).toEqual([
    "Produk tanpa nama",
    "1",
    "Rp 5.000",
    "Rp 0",
    "Rp 5.000",
  ]);
});

test("a quantity below zero has the same minus as the money", async () => {
  openReport("/reports/items", {
    items: [itemSales(bintaro, "Americano", -1200, -18_000)],
  });

  expect((await findRows())[0]).toEqual([
    "Americano",
    "−1.200",
    "−Rp 18.000",
    "Rp 0",
    "−Rp 18.000",
  ]);
});

const services = [
  itemSales(bintaro, "Isi saldo", 1, 2_000, {
    businessDate: "2026-12-19",
    passThroughAmount: 100_000,
  }),
  itemSales(bintaro, "Isi saldo", 2, 4_000, { passThroughAmount: 250_000 }),
  itemSales(bintaro, "Americano", 3, 54_000),
];

test("a service shows the money it only handed on, for the range and per day", async () => {
  openReport("/reports/items", { items: services });

  await screen.findByText(/^Sab, 19 Des/);
  const [table, days] = screen.getAllByRole("table");
  const cellsIn = (each: HTMLElement) =>
    within(each)
      .getAllByRole("row")
      .map(({ children }) => [...children].map(textOf));

  expect(cellsIn(table).map((cells) => [cells[0], cells.at(-1)])).toEqual([
    ["Produk", "Uang titipan"],
    ["Americano", "Rp 0"],
    ["Isi saldo", "Rp 350.000"],
  ]);
  expect(days).toHaveAccessibleName("Uang titipan per hari");
  expect(cellsIn(days)).toEqual([
    ["Layanan", "Uang titipan"],
    ["Isi saldoMin, 20 Des", "Rp 250.000"],
    ["Isi saldoSab, 19 Des", "Rp 100.000"],
  ]);
  expect(
    screen.getByText(/refund hanya dikurangi dari uang titipan$/),
  ).toBeInTheDocument();
});

test("a single day has its money of the services in one table", async () => {
  const { asked, untilIdle } = openReport(
    "/reports/items?from=2026-12-20&to=2026-12-20",
    { items: services },
  );

  expect((await findRows()).map((cells) => cells.at(-1))).toEqual([
    "Rp 0",
    "Rp 250.000",
  ]);
  await untilIdle();
  expect(screen.getAllByRole("table")).toHaveLength(1);
  expect(daysIn(asked)).toEqual([]);
});

test("fifty lines of services stand on a page", async () => {
  const { user } = openReport("/reports/items", {
    items: Array.from({ length: 60 }, (_, index) =>
      itemSales(bintaro, `Layanan ${index + 1}`, 1, 1_000, {
        passThroughAmount: 1_000_000 - index,
      }),
    ),
  });
  const card = within(
    (
      await screen.findAllByRole("region", { name: "Uang titipan per hari" })
    )[0],
  );
  expect(await card.findAllByRole("rowheader")).toHaveLength(50);

  await user.click(card.getByRole("button", { name: "Halaman berikutnya" }));

  expect(card.getAllByRole("rowheader")).toHaveLength(10);
  expect(card.getByText("Layanan 60")).toBeInTheDocument();
});

test("a shop without services sees nothing of money that passes through", async () => {
  openReport("/reports/items");

  await findRows();

  expect(screen.queryByText(/titipan/i)).not.toBeInTheDocument();
  expect(screen.getAllByRole("table")).toHaveLength(1);
});

const costed = (
  name: string,
  costAmount: string,
  grossProfitAmount: string,
  uncostedAmount = 0,
  passThroughAmount = 0,
) =>
  itemSales(bintaro, name, 1, 20_000, {
    costAmount,
    grossProfitAmount,
    uncostedAmount,
    passThroughAmount,
  });

test("shows the cost and the gross profit of a product over its days", async () => {
  openReport("/reports/items", {
    items: [
      {
        ...costed("Americano", "8000.3", "9999.7"),
        businessDate: "2026-12-19",
      },
      costed("Americano", "8000.3", "9999.7"),
    ],
  });

  expect((await findRows())[0].slice(-3)).toEqual([
    "Rp 40.000",
    "Rp 16.001",
    "Rp 19.999",
  ]);
  expect(screen.getAllByRole("columnheader").slice(-2).map(textOf)).toEqual([
    "Modal barang",
    "Laba kotor",
  ]);
  expect(
    screen.getByText(/refund hanya dikurangi dari modal dan laba$/),
  ).toBeInTheDocument();
});

test("what has no known cost stands apart, beside the money of a service", async () => {
  openReport("/reports/items", {
    items: [
      costed("Americano", "8000", "12000"),
      costed("Bakso", "0", "0", 20_000),
      costed("Isi saldo", "0", "20000", 0, 100_000),
    ],
  });

  expect(
    (await findRows()).slice(0, 3).map((cells) => cells.slice(-4)),
  ).toEqual([
    ["Rp 0", "Rp 8.000", "Rp 12.000", "Rp 0"],
    ["Rp 20.000", "Rp 0", "Rp 0", "Rp 0"],
    ["Rp 0", "Rp 0", "Rp 20.000", "Rp 100.000"],
  ]);
  expect(
    screen.getByRole("columnheader", { name: "Tanpa data modal" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/dikurangi dari modal, laba, dan uang titipan$/),
  ).toBeInTheDocument();
});

test("a role that does not see costs sees no profit of a product", async () => {
  // The API leaves the figures out, as the lines of the design do.
  openReport("/reports/items", {
    user: { permissions: without("costs.view") },
  });

  await findRows();

  expect(screen.queryByText(/modal|laba/i)).not.toBeInTheDocument();
});
