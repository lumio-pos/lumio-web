import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { DayCloseReport } from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import {
  budisShift,
  dayClose,
  sarisShift,
} from "../../../testing/day-close.ts";
import { hold } from "../../../testing/hold.ts";
import { openDayClose } from "../../../testing/open-day-close.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { bintaro, denpasar, kemang } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { salesRow } from "../../../testing/sales.ts";

const address = `/reports/day-close/${bintaro.id}/2026-12-19`;
const report = `/api/outlets/${bintaro.id}/day-close-reports/2026-12-19`;
const requestsIn = (asked: string[]) =>
  asked.filter((each) => each.includes("day-close-reports"));

const findTitle = () =>
  screen.findByRole("heading", { name: "Sab, 19 Des 2026", level: 1 });
/** Waits for the figures too. A table in the card has a frame of its name. */
const findCard = async (name: string) => {
  await screen.findByRole("rowheader", { name: "Total" });
  const [card] = screen.getAllByRole("region", { name });
  return within(card);
};
const cellsIn = (card: Awaited<ReturnType<typeof findCard>>) =>
  card
    .getAllByRole("row")
    .slice(1)
    .map(({ children }) => [...children].map(textOf));
const linesIn = (card: Awaited<ReturnType<typeof findCard>>) =>
  card
    .getAllByRole("term")
    .map((term) => [textOf(term), textOf(term.nextElementSibling!)]);

/** A past day with all its data. */
const completeDay = dayClose({
  isComplete: true,
  cash: {
    ...dayClose().cash,
    countedCash: 1_710_000,
    cashDifference: 5_000,
  },
  shifts: [budisShift],
  devices: [dayClose().devices[0]],
});

test("shows the day as the tills have sent it so far", async () => {
  const { asked } = openDayClose(address);

  expect(await findTitle()).toBeInTheDocument();
  expect(cellsIn(await findCard("Per metode pembayaran"))).toEqual([
    ["Tunai", "41", "Rp 1.240.000", "Rp 0", "Rp 1.240.000"],
    ["QRIS di mesin EDC", "28", "Rp 812.000", "Rp 0", "Rp 812.000"],
    ["Kartu di mesin EDC", "9", "Rp 356.000", "Rp 28.000", "Rp 328.000"],
    ["QRIS statis", "6", "Rp 148.000", "Rp 0", "Rp 148.000"],
    ["Transfer bank", "1", "Rp 96.000", "Rp 0", "Rp 96.000"],
    ["Total", "85", "Rp 2.652.000", "Rp 28.000", "Rp 2.624.000"],
  ]);
  expect(linesIn(await findCard("Kas"))).toEqual([
    ["Modal awal", "Rp 500.000"],
    ["Penjualan tunai", "Rp 1.240.000"],
    ["Refund tunai", "Rp 0"],
    ["Kas masuk", "Rp 0"],
    ["Kas keluar", "Rp 35.000"],
    ["Seharusnya ada", "Rp 1.705.000"],
    ["Dihitung", "—"],
    ["Selisih", "—"],
  ]);
  expect(cellsIn(await findCard("Shift"))).toEqual([
    ["Budi SantosoKasir A", "07.02–15.10", "-Rp 20.000", "Ditutup", ""],
    ["Sari LestariKasir B", "Sejak 15.05", "—", "Buka", ""],
  ]);
  expect(cellsIn(await findCard("Tablet"))).toEqual([
    ["Kasir ASinkron 20 Des 00.15", "Lengkap"],
    ["Kasir BSinkron 19 Des 21.40", "Tertinggal"],
  ]);
  expect(
    screen.getByText(
      "Kopi Senja · Bintaro · hari bisnis 19 Des 00.00 sampai 20 Des 00.00 WIB",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Shift Sari Lestari masih tercatat buka dan Kasir B terakhir sinkron 19 Des 21.40. Angka bisa berubah setelah tablet itu sinkron.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Dihitung dan selisih muncul setelah semua shift hari ini ditutup.",
    ),
  ).toBeInTheDocument();
  expect(document.title).toBe("Sab, 19 Des 2026 · Lumio");
  expect(requestsIn(asked)).toEqual([report]);
});

test("the totals of the tenders count payments and not sales", async () => {
  openDayClose(address);

  const card = await findCard("Per metode pembayaran");

  const headers = card.getAllByRole("columnheader");
  expect(headers.map(textOf)).toEqual([
    "Metode",
    "Pembayaran",
    "Diterima",
    "Refund",
    "Bersih",
  ]);
});

test("leads to the payments and to a shift", async () => {
  openDayClose(address);
  await findCard("Shift");

  expect(
    screen.getByRole("link", { name: "Lihat 45 pembayaran non-tunai" }),
  ).toHaveAttribute("href", `${address}/non-cash`);
  expect(screen.getByRole("link", { name: "Budi Santoso" })).toHaveAttribute(
    "href",
    `/reports/shifts/${budisShift.id}`,
  );
  expect(screen.getByRole("link", { name: "Tutup hari" })).toHaveAttribute(
    "href",
    `/reports/day-close?outletId=${bintaro.id}`,
  );
});

const [kasirA, kasirB] = dayClose().devices;
const open = (name: string | null, deviceName = "Kasir B") => ({
  ...sarisShift,
  id: `${name} ${deviceName}`,
  deviceName,
  openedBy: { ...sarisShift.openedBy, name },
});
const late = (deviceName: string, lastSyncAt: string | null) => ({
  ...kasirB,
  deviceId: deviceName,
  deviceName,
  lastSyncAt,
});

test.each<{ why: string; day: Partial<DayCloseReport>; text: string }>([
  {
    why: "only the shift",
    day: { shifts: [open("Sari Lestari")], devices: [kasirA] },
    text: "Shift Sari Lestari masih tercatat buka. Angka bisa berubah sampai shift itu ditutup.",
  },
  {
    why: "only a tablet that never synced",
    day: { shifts: [budisShift], devices: [kasirA, late("Kasir B", null)] },
    text: "Kasir B belum pernah sinkron. Angka bisa berubah setelah tablet itu sinkron.",
  },
  {
    why: "two of each, one of them without a name",
    day: {
      shifts: [open("Sari Lestari"), open(null, "Kasir C")],
      devices: [
        late("Kasir B", "2026-12-19T14:40:00.000Z"),
        late("Kasir C", null),
      ],
    },
    text: "Shift Sari Lestari dan di Kasir C masih tercatat buka, Kasir B terakhir sinkron 19 Des 21.40, dan Kasir C belum pernah sinkron. Angka bisa berubah setelah tablet itu sinkron.",
  },
  {
    why: "three of each",
    day: {
      shifts: [open("Sari"), open("Andi"), open("Dewi")],
      devices: [late("A", null), late("B", null), late("C", null)],
    },
    text: "3 shift masih tercatat buka dan 3 tablet belum sinkron. Angka bisa berubah setelah tablet itu sinkron.",
  },
  {
    why: "the day is not over",
    day: { generatedAt: "2026-12-19T16:59:00.000Z" },
    text: "Hari ini masih berjalan. Angka bisa berubah sampai hari bisnis selesai dan semua tablet sinkron.",
  },
])("says what is missing: $why", async ({ day, text }) => {
  openDayClose(address, { day: dayClose(day) });

  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(screen.getByText("Belum final")).toBeInTheDocument();
});

test("while the day runs no tablet is behind", async () => {
  openDayClose(address, {
    day: dayClose({ generatedAt: "2026-12-19T16:59:00.000Z" }),
  });

  const tablets = cellsIn(await findCard("Tablet"));

  expect(tablets.map(([, data]) => data)).toEqual(["Berjalan", "Berjalan"]);
});

test("a complete day has nothing to say", async () => {
  openDayClose(address, { day: completeDay });

  const cash = await findCard("Kas");

  expect(linesIn(cash).slice(-2)).toEqual([
    ["Dihitung", "Rp 1.710.000"],
    ["Selisih", "+Rp 5.000"],
  ]);
  expect(cash.queryByText(/ditutup/)).not.toBeInTheDocument();
  expect(screen.queryByText("Belum final")).not.toBeInTheDocument();
  expect(screen.queryByText("Belum masuk total")).not.toBeInTheDocument();
});

test.each([
  { others: "all shifts are closed", shifts: [] },
  { others: "another one is open", shifts: [sarisShift] },
])(
  "a shift that was closed without a count leaves no difference, when $others",
  async ({ shifts }) => {
    const notCounted = { countedCash: null, cashDifference: null };
    openDayClose(address, {
      day: {
        ...completeDay,
        cash: { ...completeDay.cash, ...notCounted },
        shifts: [{ ...budisShift, ...notCounted }, ...shifts],
      },
    });

    const cash = await findCard("Kas");

    expect(
      cash.getByText(
        "Ada shift yang ditutup tanpa hitungan kas, jadi selisihnya tidak diketahui.",
      ),
    ).toBeInTheDocument();
  },
);

test.each([
  {
    unreadable: 2,
    waiting: 3,
    titles: [
      "2 data dari tablet tidak bisa dibaca",
      "3 data menunggu pembukaan shift",
    ],
  },
  {
    unreadable: 0,
    waiting: 1,
    titles: ["1 data menunggu pembukaan shift"],
  },
])(
  "names $unreadable unreadable and $waiting waiting data, also on a complete day",
  async ({ unreadable, waiting, titles }) => {
    openDayClose(address, {
      day: {
        ...completeDay,
        quarantinedOperationCount: unreadable,
        unknownShiftOperationCount: waiting,
      },
    });

    const card = await findCard("Belum masuk total");

    expect(card.getAllByRole("heading", { level: 3 }).map(textOf)).toEqual(
      titles,
    );
    expect(screen.queryByText("Belum final")).not.toBeInTheDocument();
  },
);

test("a day without anything says so in its cards", async () => {
  openDayClose(address, {
    day: {
      ...completeDay,
      tenderTotals: [],
      cash: {
        openingFloat: 0,
        breakdown: { cashSales: 0, cashRefunds: 0, payIns: 0, payOuts: 0 },
        expectedCash: 0,
        countedCash: 0,
        cashDifference: 0,
      },
      shifts: [],
      devices: [],
      nonCashPaymentCount: 0,
    },
  });

  expect(cellsIn(await findCard("Per metode pembayaran"))).toEqual([
    ["Total", "0", "Rp 0", "Rp 0", "Rp 0"],
  ]);
  const cash = await findCard("Kas");
  expect(new Set(linesIn(cash).map(([, amount]) => amount))).toEqual(
    new Set(["Rp 0"]),
  );
  expect(cash.queryByText(/ditutup/)).not.toBeInTheDocument();
  expect(screen.getByText("Tidak ada shift di hari ini.")).toBeInTheDocument();
  expect(screen.getByText("Tidak ada tablet di hari ini.")).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /non-tunai/ }),
  ).not.toBeInTheDocument();
});

test("a shift that went on after the day says when it ended", async () => {
  openDayClose(address, {
    day: {
      ...completeDay,
      shifts: [
        { ...budisShift, closedAt: "2026-12-20T02:30:00.000Z" },
        // Before the end of a day that ends at four in the morning.
        { ...budisShift, id: "night", closedAt: "2026-12-19T18:30:00.000Z" },
      ],
      businessDayEndsAt: "2026-12-19T21:00:00.000Z",
    },
  });

  const shifts = cellsIn(await findCard("Shift"));

  expect(shifts.map(([, hours]) => hours)).toEqual([
    "07.02–09.30Ditutup 20 Des",
    "07.02–01.30",
  ]);
});

test("the times are those of the outlet", async () => {
  openDayClose(`/reports/day-close/${denpasar.id}/2026-12-19`, {
    day: dayClose({
      outletId: denpasar.id,
      timeZone: "Asia/Makassar",
      businessDayStartsAt: "2026-12-18T16:00:00.000Z",
      businessDayEndsAt: "2026-12-19T16:00:00.000Z",
    }),
    timeZone: "America/New_York",
  });

  const [first] = cellsIn(await findCard("Shift"));

  expect(first[1]).toBe("08.02–16.10");
  expect(
    screen.getByText(
      "Kopi Senja · Denpasar · hari bisnis 19 Des 00.00 sampai 20 Des 00.00 WITA",
    ),
  ).toBeInTheDocument();
});

test("a role that sees no shift has no link to one", async () => {
  openDayClose(address, { user: { permissions: without("shifts.view") } });

  expect(cellsIn(await findCard("Shift"))[0]).toEqual([
    "Budi SantosoKasir A",
    "07.02–15.10",
    "-Rp 20.000",
    "Ditutup",
  ]);
  expect(
    screen.queryByRole("link", { name: "Budi Santoso" }),
  ).not.toBeInTheDocument();
});

test("a day that has not begun stays unknown while the page asks again", async () => {
  const { user, router, asked, comeBackAt, untilIdle } = openDayClose(address);
  apiServer.use(http.get(report, () => fail(400, "E-100008")));
  const heading = await screen.findByRole("heading", {
    name: "Hari bisnis ini tidak ditemukan",
  });
  await untilIdle();
  const { released, release } = hold();
  apiServer.use(
    http.get(report, async () => {
      await released;
      return fail(400, "E-100008");
    }),
  );

  const isBack = comeBackAt("2026-12-20T07:40:00.000Z");
  await waitFor(() => expect(asked).toContain(report));
  expect(heading).toBeInTheDocument();
  release();
  await isBack;

  expect(heading).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tutup hari" })).toHaveAttribute(
    "href",
    `/reports/day-close?outletId=${bintaro.id}`,
  );
  await user.click(screen.getByRole("link", { name: "Lihat tutup hari" }));
  await waitFor(() =>
    expect(router.state.location.href).toBe("/reports/day-close"),
  );
});

test.each([
  [
    "a date that is none",
    `/reports/day-close/${bintaro.id}/2026-02-30`,
    `/reports/day-close?outletId=${bintaro.id}`,
  ],
  [
    "an outlet that is no id",
    "/reports/day-close/bintaro/2026-12-19",
    "/reports/day-close",
  ],
])("%s is not found, and nothing is asked", async (_, url, list) => {
  const { asked, untilIdle } = openDayClose(url);

  expect(
    await screen.findByRole("heading", {
      name: "Hari bisnis ini tidak ditemukan",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tutup hari" })).toHaveAttribute(
    "href",
    list,
  );
  await untilIdle();
  expect(requestsIn(asked)).toEqual([]);
});

test("an outlet of others is refused, and nothing is asked", async () => {
  const { asked, untilIdle } = openDayClose(address, { outlets: [kemang] });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(requestsIn(asked)).toEqual([]);
});

test("an outlet that was just taken from the person is not waited for", async () => {
  openDayClose(address, {
    outlets: [kemang],
    user: { outletIds: [bintaro.id, kemang.id] },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Tutup hari belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test("a role without the days cannot open one, and nothing is asked", async () => {
  const { asked, untilIdle } = openDayClose(address, {
    user: { permissions: without("day-close-reports.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(requestsIn(asked)).toEqual([]);
});

test("the header is there before the day is", async () => {
  openDayClose(address);
  const { released, release } = hold();
  apiServer.use(
    http.get(report, async () => {
      await released;
      return ok(dayClose());
    }),
  );

  expect(await findTitle()).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tutup hari" })).toBeInTheDocument();
  expect(screen.getByText("Memuat")).toBeInTheDocument();
  for (const table of screen.getAllByRole("table")) {
    expect(table).toHaveAttribute("aria-busy", "true");
  }
  release();

  await findCard("Kas");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test.each([
  { part: "the day", path: report },
  { part: "the list of outlets", path: "/api/outlets" },
])("when $part does not come the page asks again", async ({ path }) => {
  let isBroken = true;
  const { user } = openDayClose(address);
  apiServer.use(
    http.get(path, () => (isBroken ? fail(400, "E-100005") : undefined)),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Tutup hari belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tutup hari" })).toBeInTheDocument();

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  await findCard("Kas");
  expect(await findTitle()).toHaveFocus();
});

const withServices = [
  salesRow(bintaro, "2026-12-19", {
    totalAmount: 3_638_571,
    passThroughAmount: 6_469_431,
  }),
  // Of another outlet and of another day.
  salesRow(kemang, "2026-12-19", { passThroughAmount: 1 }),
  salesRow(bintaro, "2026-12-18", { passThroughAmount: 2 }),
];

test("says why more was received than sold", async () => {
  openDayClose(address, { sales: withServices });
  await findTitle();

  const card = within(
    await screen.findByRole("region", { name: "Diterima dan penjualan" }),
  );

  expect(linesIn(card)).toEqual([
    ["Penjualan kotor", "Rp 3.638.571"],
    ["Uang titipan", "Rp 6.469.431"],
  ]);
  expect(
    card.getByText(/^Diterima juga berisi uang titipan/),
  ).toBeInTheDocument();
});

test("a day without services has no word about them", async () => {
  const { untilIdle } = openDayClose(address);
  await findCard("Shift");
  await untilIdle();

  expect(screen.queryByText(/titipan/i)).not.toBeInTheDocument();
});

test("a role without the sales reports is not asked for them", async () => {
  const { asked, untilIdle } = openDayClose(address, {
    sales: withServices,
    user: { permissions: without("reports.view") },
  });
  await findCard("Shift");
  await untilIdle();

  expect(asked.filter((each) => each.includes("sales-summary"))).toEqual([]);
  expect(screen.queryByText(/titipan/i)).not.toBeInTheDocument();
});

test("when only the sales fail, the day stays and they can be asked again", async () => {
  let isBroken = true;
  const { user } = openDayClose(address, { sales: withServices });
  apiServer.use(
    http.get("/api/reports/sales-summary", () =>
      isBroken ? fail(400, "E-100008") : undefined,
    ),
  );
  await findCard("Per metode pembayaran");
  const retry = await screen.findByRole("button", { name: "Coba lagi" });
  expect(
    screen.getByText("Penjualan hari ini belum bisa dibuka"),
  ).toBeInTheDocument();

  isBroken = false;
  await user.click(retry);

  expect(await screen.findByText("Rp 6.469.431")).toBeInTheDocument();
  await waitFor(async () => expect(await findTitle()).toHaveFocus());
});

test("a day on which more came back than went in says so", async () => {
  openDayClose(address, {
    sales: [salesRow(bintaro, "2026-12-19", { passThroughAmount: -500_000 })],
  });

  expect(await screen.findByText("-Rp 500.000")).toBeInTheDocument();
  expect(screen.getByText(/^Uang titipan minus karena/)).toBeInTheDocument();
  expect(screen.queryByText(/^Diterima juga berisi/)).not.toBeInTheDocument();
});
