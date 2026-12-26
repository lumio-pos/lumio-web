import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { Shift } from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import {
  budisShift,
  openShiftReport,
  sarisShift,
  shiftReport,
} from "../../../testing/day-close.ts";
import { device } from "../../../testing/devices.ts";
import { hold } from "../../../testing/hold.ts";
import { openDayClose } from "../../../testing/open-day-close.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { bintaro, denpasar } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";

const url = `/reports/shifts/${budisShift.id}`;
const openUrl = `/reports/shifts/${sarisShift.id}`;
const report = `/api/shifts/${budisShift.id}/report`;
const requestsIn = (asked: string[]) =>
  asked.filter((address) => /shifts|devices/.test(address));
const neverSynced = device(bintaro, { lastSyncAt: null });

const findTitle = (name = "Shift Budi Santoso") =>
  screen.findByRole("heading", { name, level: 1 });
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

test("shows a closed shift with what it took and what is missing", async () => {
  const { asked, untilIdle } = openDayClose(url);

  expect(await findTitle()).toBeInTheDocument();
  expect(cellsIn(await findCard("Per metode pembayaran"))).toEqual([
    ["Tunai", "23", "Rp 655.000", "Rp 0", "Rp 655.000"],
    ["QRIS di mesin EDC", "11", "Rp 318.000", "Rp 0", "Rp 318.000"],
    ["Kartu di mesin EDC", "4", "Rp 164.000", "Rp 0", "Rp 164.000"],
    ["QRIS statis", "3", "Rp 70.000", "Rp 0", "Rp 70.000"],
    ["Total", "41", "Rp 1.207.000", "Rp 0", "Rp 1.207.000"],
  ]);
  const cash = await findCard("Kas");
  expect(linesIn(cash)).toEqual([
    ["Modal awal", "Rp 250.000"],
    ["Penjualan tunai", "Rp 655.000"],
    ["Refund tunai", "Rp 0"],
    ["Kas masuk", "Rp 0"],
    ["Kas keluar", "Rp 35.000"],
    ["Seharusnya ada", "Rp 870.000"],
    ["Dihitung", "Rp 850.000"],
    ["Selisih", "−Rp 20.000"],
  ]);
  expect(cellsIn(await findCard("Kas masuk dan keluar"))).toEqual([
    [
      "11.20",
      "Kas keluar",
      "Beli es batu 2 karung",
      "Budi Santoso",
      "−Rp 35.000",
    ],
  ]);
  expect(linesIn(await findCard("Ringkasan"))).toEqual([
    ["Transaksi", "41"],
    ["Diskon", "Rp 22.000"],
    ["PBJT", "Rp 109.700"],
    ["Dibuka oleh", "Budi Santoso"],
    ["Ditutup oleh", "Budi Santoso"],
  ]);
  expect(
    screen.getByText(
      "Kasir A · Kopi Senja · Bintaro · 19 Des 07.02 sampai 15.10 · ditutup di tablet",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Lihat 41 transaksi" }),
  ).toHaveAttribute("href", `/reports/transactions?shiftId=${budisShift.id}`);
  expect(document.title).toBe("Shift Budi Santoso · Lumio");
  expect(screen.queryByText("Shift masih buka")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tutup shift dari sini" }),
  ).not.toBeInTheDocument();
  await untilIdle();
  // The last sync says nothing about a shift that is over.
  expect(requestsIn(asked)).toEqual([report]);
});

test("an open shift says what is not known yet, and when its till synced", async () => {
  openDayClose(openUrl, { shift: openShiftReport() });

  expect(await findTitle("Shift Sari Lestari")).toBeInTheDocument();
  expect(
    await screen.findByText(
      "Kasir B · Kopi Senja · Bintaro · dibuka 19 Des 15.05 · terakhir sinkron 19 Des 21.40",
    ),
  ).toBeInTheDocument();
  const cash = await findCard("Kas");
  expect(linesIn(cash).slice(-2)).toEqual([
    ["Dihitung", "—"],
    ["Selisih", "—"],
  ]);
  expect(
    cash.getByText(
      "Angka sampai sinkron terakhir. Dihitung dan selisih muncul setelah shift ditutup.",
    ),
  ).toBeInTheDocument();
  expect(
    (await findCard("Kas masuk dan keluar")).getByText(
      "Belum ada kas masuk atau keluar sampai sinkron terakhir.",
    ),
  ).toBeInTheDocument();
  expect(linesIn(await findCard("Ringkasan")).at(-1)).toEqual([
    "Ditutup oleh",
    "—",
  ]);
  expect(
    screen.getByText(
      "Tutup shift di tablet kalau masih bisa. Tutup dari sini hanya kalau tablet hilang atau rusak.",
    ),
  ).toBeInTheDocument();
});

const short = "Cek catatan kas keluar di bawah, atau tanyakan ke kasir.";
const over = "Cek catatan kas masuk di bawah, atau tanyakan ke kasir.";
test.each([
  { difference: -20_000, note: `Kas kurang dari seharusnya. ${short}` },
  { difference: 5_000, note: `Kas lebih dari seharusnya. ${over}` },
  { difference: 0, note: null },
  { difference: null, note: "Shift ditutup tanpa hitungan kas." },
])(
  "a difference of $difference has its own words",
  async ({ difference, note }) => {
    openDayClose(url, {
      shift: shiftReport({
        shift: { ...budisShift, cashDifference: difference },
      }),
    });

    const cash = await findCard("Kas");

    if (note === null) expect(cash.queryByText(/\.$/)).not.toBeInTheDocument();
    else expect(cash.getByText(note)).toBeInTheDocument();
  },
);

const lateText =
  "Ada data dari tablet yang masuk setelah shift ditutup. Angkanya sudah ikut dihitung.";
const oddText =
  "Ada data shift ini yang tidak wajar. Cocokkan kas dan catatannya.";
test.each<{ flags: Shift["flags"]; text: string }>([
  { flags: ["ops_after_close"], text: lateText },
  { flags: ["clock_out_of_range", "second_open_on_device"], text: oddText },
  {
    flags: ["value_out_of_range", "ops_after_close"],
    text: `${lateText} ${oddText}`,
  },
])("a shift with $flags is to be checked", async ({ flags, text }) => {
  openDayClose(url, {
    shift: shiftReport({ shift: { ...budisShift, flags } }),
  });

  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(screen.getByText("Perlu dicek")).toBeInTheDocument();
});

test("money in, money out and refunds have their direction and their date", async () => {
  const [out] = shiftReport().cashMovements;
  openDayClose(url, {
    shift: shiftReport({
      cashMovements: [
        { ...out, id: "in", kind: "pay_in", amount: 100_000 },
        {
          ...out,
          id: "refund",
          kind: "cash_refund",
          amount: 24_000,
          note: null,
          reason: null,
        },
        { ...out, createdAt: "2026-12-19T18:20:00.000Z" },
      ],
    }),
  });

  const rows = cellsIn(await findCard("Kas masuk dan keluar"));

  expect(
    rows.map(([time, kind, note, , amount]) => [time, kind, note, amount]),
  ).toEqual([
    ["11.20", "Kas masuk", "Beli es batu 2 karung", "+Rp 100.000"],
    ["11.20", "Refund tunai", "—", "−Rp 24.000"],
    ["01.2020 Des", "Kas keluar", "Beli es batu 2 karung", "−Rp 35.000"],
  ]);
});

test("a closed shift without money in or out says so", async () => {
  openDayClose(url, { shift: shiftReport({ cashMovements: [] }) });

  expect(
    (await findCard("Kas masuk dan keluar")).getByText(
      "Tidak ada kas masuk atau keluar.",
    ),
  ).toBeInTheDocument();
});

test("a shift over midnight, closed from the office, says so", async () => {
  openDayClose(url, {
    shift: shiftReport({
      shift: {
        ...budisShift,
        closedAt: "2026-12-20T02:30:00.000Z",
        closeSource: "back_office",
        forceCloseNote: "Lupa ditutup",
      },
    }),
  });

  expect(
    await screen.findByText(
      "Kasir A · Kopi Senja · Bintaro · 19 Des 07.02 sampai 20 Des 09.30 · ditutup dari back office",
    ),
  ).toBeInTheDocument();
  expect(linesIn(await findCard("Ringkasan")).slice(-2)).toEqual([
    ["Ditutup oleh", "Budi Santoso"],
    ["Alasan", "Lupa ditutup"],
  ]);
});

test("the times are those of the outlet, and name its zone to somebody elsewhere", async () => {
  openDayClose(url, {
    shift: shiftReport({
      outletName: denpasar.name,
      timeZone: "Asia/Makassar",
    }),
  });

  expect(
    await screen.findByText(
      "Kasir A · Kopi Senja · Denpasar · 19 Des 08.02 WITA sampai 16.10 WITA · ditutup di tablet",
    ),
  ).toBeInTheDocument();
});

test("a shift of nobody is called after its till", async () => {
  openDayClose(url, {
    shift: shiftReport({
      shift: {
        ...budisShift,
        openedBy: { ...budisShift.openedBy, name: null },
      },
    }),
  });

  expect(await findTitle("Shift di Kasir A")).toBeInTheDocument();
  expect(linesIn(await findCard("Ringkasan")).slice(-2)).toEqual([
    ["Dibuka oleh", "Tanpa nama"],
    ["Ditutup oleh", "Budi Santoso"],
  ]);
});

test.each([
  {
    role: "a role with the days",
    missing: [],
    name: "Sab, 19 Des 2026",
    href: `/reports/day-close/${bintaro.id}/2026-12-19`,
  },
  {
    role: "a role without the days",
    missing: ["day-close-reports.view" as const],
    name: "Laporan",
    href: "/reports",
  },
])("$role finds its way back", async ({ missing, name, href }) => {
  openDayClose(url, { user: { permissions: without(...missing) } });
  await findCard("Kas");

  const main = within(screen.getByRole("main"));

  expect(main.getByRole("link", { name })).toHaveAttribute("href", href);
});

test.each([
  { why: "the till never synced", answer: () => ok(neverSynced) },
  { why: "the till does not come", answer: () => fail(404, "E-130003") },
])("$why, so the last sync is left out", async ({ answer }) => {
  const { untilIdle } = openDayClose(openUrl, { shift: openShiftReport() });
  apiServer.use(http.get("/api/devices/:deviceId", answer));
  await findCard("Kas");
  await untilIdle();

  expect(
    screen.getByText("Kasir B · Kopi Senja · Bintaro · dibuka 19 Des 15.05"),
  ).toBeInTheDocument();
});

test.each([
  {
    who: "a role that sees no sale",
    answers: { user: { permissions: without("sales.view") } },
  },
  {
    who: "a shift without a sale",
    answers: { shift: shiftReport({ salesCount: 0 }) },
  },
])("$who has no link to the sales", async ({ answers }) => {
  openDayClose(url, answers);

  await findCard("Ringkasan");

  expect(
    screen.queryByRole("link", { name: /transaksi$/ }),
  ).not.toBeInTheDocument();
});

test("a role that sees no till does not ask for one", async () => {
  const { asked, untilIdle } = openDayClose(openUrl, {
    shift: openShiftReport(),
    user: { permissions: without("devices.view") },
  });
  await findCard("Kas");
  await untilIdle();

  expect(requestsIn(asked)).toEqual([`/api/shifts/${sarisShift.id}/report`]);
});

test("a shift that is not found stays so while the page asks again", async () => {
  const { user, router, asked, comeBackAt, untilIdle } = openDayClose(url);
  apiServer.use(http.get(report, () => fail(404, "E-150001")));
  const heading = await screen.findByRole("heading", {
    name: "Shift ini tidak ditemukan",
  });
  await untilIdle();
  const { released, release } = hold();
  apiServer.use(
    http.get(report, async () => {
      await released;
      return fail(404, "E-150001");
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
    "/reports/day-close",
  );
  await user.click(screen.getByRole("link", { name: "Lihat tutup hari" }));
  await waitFor(() =>
    expect(router.state.location.href).toBe("/reports/day-close"),
  );
});

test("an address that is no shift asks for nothing", async () => {
  const { asked, untilIdle } = openDayClose("/reports/shifts/budi", {
    user: { permissions: without("day-close-reports.view") },
  });

  expect(
    await screen.findByRole("heading", { name: "Shift ini tidak ditemukan" }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(requestsIn(asked)).toEqual([]);
  expect(
    within(screen.getByRole("main")).getByRole("link", { name: "Laporan" }),
  ).toHaveAttribute("href", "/reports");
  expect(
    screen.queryByRole("link", { name: "Lihat tutup hari" }),
  ).not.toBeInTheDocument();
});

test("a role without the shifts sees none, and nothing is asked", async () => {
  const { asked, untilIdle } = openDayClose(url, {
    user: { permissions: without("shifts.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(requestsIn(asked)).toEqual([]);
});

test("the header is there before the shift is", async () => {
  openDayClose(url);
  const { released, release } = hold();
  apiServer.use(
    http.get(report, async () => {
      await released;
      return ok(shiftReport());
    }),
  );

  expect(await findTitle("Shift")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tutup hari" })).toBeInTheDocument();
  expect(screen.getByText("Memuat")).toBeInTheDocument();
  for (const table of screen.getAllByRole("table")) {
    expect(table).toHaveAttribute("aria-busy", "true");
  }
  release();

  expect(await findTitle()).toBeInTheDocument();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test("a shift that does not come can be asked for again", async () => {
  let isBroken = true;
  const { user } = openDayClose(url);
  apiServer.use(
    http.get(report, () => (isBroken ? fail(400, "E-100005") : undefined)),
  );
  expect(
    await screen.findByRole("heading", { name: "Shift belum bisa dibuka" }),
  ).toBeInTheDocument();

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  await waitFor(async () => expect(await findTitle()).toHaveFocus());
});

test("says why a shift received more than it sold", async () => {
  openDayClose(url, {
    shift: shiftReport({ totalAmount: 207_000, passThroughAmount: 1_000_000 }),
  });

  expect(linesIn(await findCard("Diterima dan penjualan"))).toEqual([
    ["Penjualan kotor", "Rp 207.000"],
    ["Uang titipan", "Rp 1.000.000"],
    ["Diterima", "Rp 1.207.000"],
  ]);
});

test("a shift without services has no word about them", async () => {
  openDayClose(url);
  await findCard("Ringkasan");

  expect(screen.queryByText(/titipan/i)).not.toBeInTheDocument();
});
