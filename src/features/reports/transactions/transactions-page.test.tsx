import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { device } from "../../../testing/devices.ts";
import { hold } from "../../../testing/hold.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { openTransactions } from "../../../testing/open-transactions.ts";
import { bintaro, denpasar, kemang } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { openShift } from "../../../testing/shifts.ts";
import {
  cashier,
  saleShiftId,
  saleSummary,
  till,
} from "../../../testing/transactions.ts";

const saturday = `/reports/transactions?outletId=${bintaro.id}&from=2026-12-19&to=2026-12-19`;
const saturdayParams = `businessDateFrom=2026-12-19&businessDateTo=2026-12-19&outletId=${bintaro.id}`;

const salesIn = (asked: string[]) =>
  asked.filter((address) => /^\/api\/sales\b/.test(address));

/** The texts of the rows, once the sales are there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}

const findNumbers = async () =>
  (await findRows()).map(([, receipt]) => receipt.slice(0, 12));

const queryDownload = () => screen.queryByRole("button", { name: "Unduh CSV" });
const csvHint =
  "CSV mengikuti tanggal dan outlet saja. Pencarian, metode, dan status tidak ikut.";

const choose = async (
  { click }: ReturnType<typeof openTransactions>["user"],
  label: string,
  option: string,
) => {
  await click(screen.getByRole("button", { name: new RegExp(`${label}$`) }));
  await click(await screen.findByRole("option", { name: option }));
};

test("lists the sales of a day, the newest first", async () => {
  const { asked } = openTransactions(saturday);

  expect(await findRows()).toEqual([
    [
      "21.32",
      "BTR-B-000486Pesanan 51",
      "Sari LestariKasir B",
      "QRIS di mesin EDC",
      "Lunas",
      "Rp 44.000",
      "",
    ],
    [
      "21.05",
      "BTR-B-000481Pesanan 49",
      "Sari LestariKasir B",
      "Kartu di mesin EDC",
      "Lunas",
      "Rp 68.000",
      "",
    ],
    [
      "20.47",
      "BTR-B-000477Pesanan 46",
      "Sari LestariKasir B",
      "QRIS statis",
      "Lunas",
      "Rp 26.000",
      "",
    ],
    [
      "20.12",
      "BTR-B-000472Pesanan 44 · total tidak cocok",
      "Sari LestariKasir B",
      "Tunai",
      "Perlu dicek",
      "Rp 57.000",
      "",
    ],
    [
      "19.42",
      "BTR-B-000470Pesanan 38",
      "Sari LestariKasir B",
      "Kartu di mesin EDC",
      "Refund sebagian",
      "Rp 82.000",
      "",
    ],
    [
      "18.12",
      "BTR-B-000455Pesanan 30",
      "Sari LestariKasir B",
      "Transfer bank",
      "Lunas",
      "Rp 96.000",
      "",
    ],
    [
      "14.51",
      "BTR-A-000402Pesanan 22",
      "Budi SantosoKasir A",
      "Tunai + QRIS statis",
      "Direfund",
      "Rp 64.000",
      "",
    ],
  ]);
  expect(salesIn(asked)).toEqual([`/api/sales?${saturdayParams}&limit=50`]);
  expect(screen.getByRole("link", { name: "Transaksi" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).not.toBeInTheDocument();
});

test("over several days and outlets a row has its date, its outlet and the clock there", async () => {
  openTransactions("/reports/transactions", {
    transactions: [
      saleSummary("0486", "14:32"),
      saleSummary("0101", "16:30", {
        outletId: denpasar.id,
        flags: ["clock_out_of_range", "totals_mismatch"],
      }),
    ],
  });

  const rows = await findRows();

  expect(rows.map((row) => row.slice(0, 2))).toEqual([
    ["19 Des, 21.32 WIB", "BTR-B-000486Pesanan 0486 · Kopi Senja · Bintaro"],
    // It is another date there already.
    [
      "20 Des, 00.30 WITA",
      "BTR-B-000101Pesanan 0101 · jam tablet tidak cocok · Kopi Senja · Denpasar",
    ],
  ]);
});

test("a name that nobody told stays open", async () => {
  openTransactions(saturday, {
    transactions: [
      saleSummary("0486", "14:32"),
      saleSummary("0481", "14:05", { staffId: "gone", deviceId: "gone" }),
      saleSummary("0101", "13:00", { tenders: [], totalAmount: 0 }),
    ],
    people: [{ ...cashier, isActive: false }],
    tills: [device(bintaro, { ...till, state: "revoked" })],
  });

  const rows = await findRows();

  expect(rows.map((row) => row.slice(2, 4))).toEqual([
    ["Sari LestariKasir B", "Kartu di mesin EDC"],
    ["—", "Kartu di mesin EDC"],
    ["Sari LestariKasir B", "—"],
  ]);
});

test.each([
  { missing: ["staff.view" as const], cashierText: "—Kasir B" },
  { missing: ["devices.view" as const], cashierText: "Sari Lestari" },
  {
    missing: ["staff.view" as const, "devices.view" as const],
    cashierText: "Kartu di mesin EDC",
  },
])(
  "without $missing the rest is there and nothing is asked for it",
  async ({ missing, cashierText }) => {
    const { asked, untilIdle } = openTransactions(saturday, {
      transactions: [saleSummary("0486", "14:32")],
      user: { permissions: without(...missing) },
    });

    const [row] = await findRows();
    await untilIdle();

    expect(row[2]).toBe(cashierText);
    const lists = {
      "staff.view": "/api/staff?",
      "devices.view": "/api/devices",
    };
    for (const permission of missing) {
      expect(
        asked.filter((address) => address.startsWith(lists[permission])),
      ).toEqual([]);
    }
  },
);

test("the names come later than the sales, and a list that fails leaves them out", async () => {
  const { released, release } = hold();
  const { untilIdle } = openTransactions(saturday, {
    transactions: [saleSummary("0486", "14:32")],
  });
  apiServer.use(
    http.get("/api/staff", async () => {
      await released;
      return fail(400, "E-100008");
    }),
  );

  expect((await findRows())[0].slice(0, 3)).toEqual([
    "21.32",
    "BTR-B-000486Pesanan 0486",
    "Kasir B",
  ]);
  release();
  await untilIdle();

  expect((await findRows())[0][2]).toBe("—Kasir B");
});

test("the search takes the number of a receipt or of an order", async () => {
  const { user, router, asked } = openTransactions(saturday);
  await findRows();
  const search = screen.getByRole("searchbox", {
    name: "No. struk atau no. pesanan",
  });
  asked.length = 0;

  await user.type(search, " BTR-B-000470 ");

  await waitFor(async () =>
    expect(await findNumbers()).toEqual(["BTR-B-000470"]),
  );
  expect(salesIn(asked)).toEqual([
    `/api/sales?${saturdayParams}&receiptNumber=BTR-B-000470&limit=50`,
  ]);
  expect(router.state.location.search).toMatchObject({
    search: "BTR-B-000470",
  });

  asked.length = 0;
  await user.clear(search);
  await user.type(search, "22");

  await waitFor(async () =>
    expect(await findNumbers()).toEqual(["BTR-A-000402"]),
  );
  expect(salesIn(asked).slice(-2)).toEqual([
    `/api/sales?${saturdayParams}&receiptNumber=22&limit=50`,
    `/api/sales?${saturdayParams}&orderNumber=22&limit=50`,
  ]);
});

test("the filters stand in the address, and one button takes them all away", async () => {
  const { user, router, asked } = openTransactions(saturday);
  await findRows();

  await choose(user, "Metode", "Tunai");
  await waitFor(async () =>
    expect(await findNumbers()).toEqual(["BTR-B-000472", "BTR-A-000402"]),
  );
  await choose(user, "Status", "Direfund");
  await waitFor(async () =>
    expect(await findNumbers()).toEqual(["BTR-A-000402"]),
  );
  expect(salesIn(asked).at(-1)).toBe(
    `/api/sales?${saturdayParams}&tenderKind=cash&status=refunded&limit=50`,
  );

  await user.type(screen.getByRole("searchbox"), "99");
  expect(
    await screen.findByRole("heading", { name: "Transaksi tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Tulis nomor struk atau nomor pesanan selengkapnya, atau ubah filternya.",
    ),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(await findRows()).toHaveLength(7);
  expect(router.state.location.search).toEqual({
    outletId: bintaro.id,
    from: "2026-12-19",
    to: "2026-12-19",
  });
  expect(screen.getByRole("searchbox")).toHaveValue("");
  expect(screen.getByRole("heading", { name: "Laporan" })).toHaveFocus();
});

test("all filters can come from the address, and nonsense is left out", async () => {
  const { router, asked } = openTransactions(
    `${saturday}&search=22&method=cash&status=refunded&shiftId=1`,
  );

  expect(await findNumbers()).toEqual(["BTR-A-000402"]);
  expect(router.state.location.search).not.toHaveProperty("shiftId");
  expect(salesIn(asked)[0]).toBe(
    `/api/sales?${saturdayParams}&tenderKind=cash&status=refunded&receiptNumber=22&limit=50`,
  );
});

const manySales = Array.from({ length: 120 }, (_, index) =>
  saleSummary(String(9999 - index), "14:32", { orderNumber: "7" }),
);

test("the sales come fifty at a time, also those of a search", async () => {
  const { user, asked } = openTransactions(`${saturday}&search=7`, {
    transactions: manySales,
  });
  expect(await findRows()).toHaveLength(50);

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
  await waitFor(async () => expect(await findRows()).toHaveLength(100));
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/sales", async () => {
      await released;
      return undefined;
    }),
  );
  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: /Muat lebih banyak/ }),
    ).toHaveAttribute("aria-disabled", "true"),
  );
  release();
  await waitFor(async () => expect(await findRows()).toHaveLength(120));

  const numbers = await findNumbers();
  expect(new Set(numbers).size).toBe(120);
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).not.toBeInTheDocument();
  expect(screen.getByText("Semua sudah tampil")).toHaveFocus();
  expect(salesIn(asked)).toEqual([
    `/api/sales?${saturdayParams}&receiptNumber=7&limit=50`,
    `/api/sales?${saturdayParams}&orderNumber=7&limit=50`,
    `/api/sales?${saturdayParams}&orderNumber=7&limit=50&cursor=50`,
    `/api/sales?${saturdayParams}&orderNumber=7&limit=50&cursor=100`,
  ]);
});

test("the sales stay when the next ones do not come", async () => {
  let isBroken = false;
  const { user } = openTransactions(saturday, { transactions: manySales });
  await findRows();
  isBroken = true;
  apiServer.use(
    http.get("/api/sales", () =>
      isBroken ? fail(400, "E-100011") : undefined,
    ),
  );

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));

  expect(await screen.findByText("Belum bisa dimuat.")).toBeInTheDocument();
  expect(await findRows()).toHaveLength(50);
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await waitFor(async () => expect(await findRows()).toHaveLength(100));
});

const ofShift = `/reports/transactions?shiftId=${saleShiftId}`;
const shift = openShift(bintaro, {
  id: saleShiftId,
  openedBy: { id: cashier.id, name: cashier.name },
});
const noCash = { cashSales: 0, cashRefunds: 0, payIns: 0, payOuts: 0 };

function answerShift(
  answer = () => ok({ shift, cashBreakdown: noCash, tenderTotals: [] }),
) {
  apiServer.use(http.get(`/api/shifts/${saleShiftId}`, answer));
}

test("the sales of one shift come whole, and a button leaves it", async () => {
  const { user, router, asked } = openTransactions(ofShift, {
    transactions: [
      saleSummary("0486", "17:10", { businessDate: "2026-12-20" }),
      saleSummary("0481", "14:05", { shiftId: "other" }),
      saleSummary("0477", "13:47"),
    ],
  });
  answerShift();

  const rows = await findRows();

  // A shift can go on after midnight.
  expect(rows.map(([time]) => time)).toEqual([
    "20 Des, 00.10",
    "19 Des, 20.47",
  ]);
  expect(salesIn(asked)).toEqual([
    `/api/sales?shiftId=${saleShiftId}&outletId=${bintaro.id}&limit=50`,
  ]);
  expect(
    screen.queryByRole("button", { name: /Tanggal$/ }),
  ).not.toBeInTheDocument();
  const button = screen.getByRole("button", { name: "Shift Sari Lestari" });
  expect(button).toHaveAccessibleDescription("Hapus filter shift");
  // The file goes by dates.
  expect(queryDownload()).not.toBeInTheDocument();
  expect(screen.queryByText(csvHint)).not.toBeInTheDocument();

  await user.click(button);

  expect(
    await screen.findByRole("button", { name: /Tanggal$/ }),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
  expect(screen.getByRole("heading", { name: "Laporan" })).toHaveFocus();
});

test("an order is found in a shift, and another outlet leaves the shift", async () => {
  const { user, router, asked } = openTransactions(`${ofShift}&search=51`);
  answerShift();

  expect(await findNumbers()).toEqual(["BTR-B-000486"]);
  expect(salesIn(asked).at(-1)).toBe(
    `/api/sales?shiftId=${saleShiftId}&outletId=${bintaro.id}&orderNumber=51&limit=50`,
  );

  await choose(user, "Outlet", "Kopi Senja · Kemang");

  await waitFor(() =>
    expect(router.state.location.search).toEqual({
      outletId: kemang.id,
      search: "51",
    }),
  );
});

test("a shift that nobody knows has no name and no sale", async () => {
  const { asked, untilIdle } = openTransactions(ofShift, { transactions: [] });
  answerShift(() => fail(404, "E-150001"));

  const heading = { name: "Transaksi tidak ditemukan" };
  expect(await screen.findByRole("heading", heading)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Shift" })).toBeInTheDocument();

  // The same while it asks again.
  await untilIdle();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/shifts/:shiftId", async () => {
      await released;
      return undefined;
    }),
  );
  asked.length = 0;
  vi.setSystemTime("2026-12-20T08:33:00.000Z");
  window.dispatchEvent(new Event("visibilitychange"));

  await waitFor(() => expect(asked.join()).toContain("/api/shifts/"));
  expect(screen.getByRole("heading", heading)).toBeInTheDocument();
  release();
  await untilIdle();
});

test("the search works in a shift that nobody knows", async () => {
  openTransactions(`${ofShift}&search=99`);
  answerShift(() => fail(404, "E-150001"));

  expect(
    await screen.findByRole("heading", { name: "Transaksi tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("searchbox")).toHaveValue("99");
});

test("nothing is asked about a shift in an outlet of others", async () => {
  const { asked, untilIdle } = openTransactions(
    `${ofShift}&outletId=${denpasar.id}`,
    { outlets: [bintaro, kemang] },
  );
  answerShift();

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(salesIn(asked)).toEqual([]);
  expect(asked.join()).not.toContain("/api/shifts");
});

test("the sales of a shift wait for the outlets and their clocks", async () => {
  const { released, release } = hold();
  const { asked, queryClient } = openTransactions(ofShift);
  answerShift();
  apiServer.use(
    http.get("/api/outlets", async () => {
      await released;
      return undefined;
    }),
  );

  await screen.findByRole("button", { name: "Shift Sari Lestari" });
  // Only the outlets are still to come.
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));
  expect(salesIn(asked)).toEqual([]);
  release();

  const [[time]] = await findRows();
  expect(time).toBe("19 Des, 21.32");
});

test("a role that may not see shifts gets the sales by date", async () => {
  const { asked } = openTransactions(ofShift, {
    user: { permissions: without("shifts.view") },
  });

  await findRows();

  expect(salesIn(asked)).toEqual([
    "/api/sales?businessDateFrom=2026-12-14&businessDateTo=2026-12-20&limit=50",
  ]);
  expect(asked.join()).not.toContain("/api/shifts");
});

test("the file has every sale and refund of the dates and the outlet", async () => {
  const { user, asked } = openTransactions(
    `${saturday}&search=BTR-B-000470&method=cash&status=paid`,
  );
  apiServer.use(
    http.get("/api/reports/:report/export", () => fail(503, "E-600003")),
  );
  await screen.findByRole("heading", { name: "Transaksi tidak ditemukan" });
  expect(screen.getByText(csvHint)).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Unduh CSV" }));

  expect(
    await screen.findByText(
      "Unduhan lain masih berjalan. Coba lagi sebentar lagi.",
    ),
  ).toBeInTheDocument();
  expect(asked).toContain(
    `/api/reports/sales_refunds/export?${saturdayParams}`,
  );
});

test("a role that may not take a report along has no file", async () => {
  openTransactions(saturday, {
    user: { permissions: without("reports.export") },
  });

  await findRows();

  expect(queryDownload()).not.toBeInTheDocument();
  expect(screen.queryByText(csvHint)).not.toBeInTheDocument();
});

test("dates without a sale offer other dates", async () => {
  const { user } = openTransactions(saturday, { transactions: [] });

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada penjualan di rentang ini",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Pilih tanggal lain, atau cek apakah tablet kasir di outlet ini sudah sinkron.",
    ),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Ubah tanggal" }));
  expect(
    await screen.findByRole("button", { name: "Hari ini" }),
  ).toBeInTheDocument();
});

test("while another filter loads the last sales stay, but not an empty list", async () => {
  const { user } = openTransactions(`${saturday}&search=99`);
  await screen.findByRole("heading", { name: "Transaksi tidak ditemukan" });
  const first = hold();
  apiServer.use(
    http.get("/api/sales", async () => {
      await first.released;
      return undefined;
    }),
  );

  await user.clear(screen.getByRole("searchbox"));
  await waitFor(() =>
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true"),
  );
  expect(
    screen.queryByRole("heading", { name: "Transaksi tidak ditemukan" }),
  ).not.toBeInTheDocument();
  first.release();
  expect(await findRows()).toHaveLength(7);
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "false");

  const second = hold();
  apiServer.use(
    http.get("/api/sales", async () => {
      await second.released;
      return undefined;
    }),
  );
  await choose(user, "Metode", "Tunai");
  await waitFor(() =>
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true"),
  );
  expect(await findRows()).toHaveLength(7);
  second.release();
  await waitFor(async () => expect(await findRows()).toHaveLength(2));
});

test("when the sales do not come the page says so and asks again", async () => {
  let isBroken = true;
  const { user } = openTransactions(saturday);
  apiServer.use(
    http.get("/api/sales", () =>
      isBroken ? fail(400, "E-100008") : undefined,
    ),
  );

  const title = await screen.findByRole("heading", {
    name: "Daftar transaksi belum bisa dibuka",
  });
  expect(title).toBeInTheDocument();
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(7);
  expect(screen.getByRole("heading", { name: "Laporan" })).toHaveFocus();
});

test("a role that may see only sales starts here", async () => {
  const { router } = openTransactions("/reports", {
    user: { permissions: ["outlets.view", "sales.view"] },
  });

  await findRows();

  expect(router.state.location.pathname).toBe("/reports/transactions");
  const tabs = within(
    screen.getByRole("navigation", { name: "Bagian laporan" }),
  );
  expect(tabs.getAllByRole("link").map(textOf)).toEqual([
    "Transaksi",
    "Refund",
  ]);
});

test("a role that may not see sales has no tab and no page", async () => {
  const { asked, untilIdle } = openTransactions(saturday, {
    user: { permissions: without("sales.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(salesIn(asked)).toEqual([]);
});
