import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import {
  budisShift,
  openShiftReport,
  sarisShift,
} from "../../../testing/day-close.ts";
import { hold } from "../../../testing/hold.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { findRows } from "../../../testing/open-products.ts";
import { openShifts } from "../../../testing/open-shifts.ts";
import { bintaro, denpasar } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { shiftList } from "../../../testing/shift-list.ts";

const path = "/reports/shifts";
const week = "businessDateFrom=2026-12-14&businessDateTo=2026-12-20";

const shiftsIn = (asked: string[]) =>
  asked.filter((address) => /^\/api\/shifts(\?|$)/.test(address));

const choose = async (
  { click }: ReturnType<typeof openShifts>["user"],
  label: string,
  option: string,
) => {
  await click(screen.getByRole("button", { name: new RegExp(`${label}$`) }));
  await click(await screen.findByRole("option", { name: option }));
};

test("lists the shifts of all outlets, each by the clock there", async () => {
  const { asked } = openShifts(path);

  expect(await findRows()).toEqual([
    [
      "Sari LestariKasir B · Kopi Senja · Bintaro",
      "Sab, 19 Des",
      "Sejak 15.05 WIB",
      "—",
      "Buka",
      "",
    ],
    [
      "Budi SantosoKasir A · Kopi Senja · Bintaro",
      "Sab, 19 Des",
      "07.02–15.10 WIB",
      "−Rp 20.000",
      "Ditutup",
      "",
    ],
    [
      "Made WirawanKasir Depan · Kopi Senja · Denpasar",
      "Jum, 18 Des",
      "16.00–00.30 WITADitutup 19 Des",
      "+Rp 5.000",
      "Ditutup",
      "",
    ],
    [
      "Budi SantosoKasir A · Kopi Senja · Kemang",
      "Kam, 17 Des",
      "08.00–16.00 WIB",
      "Rp 0",
      "Ditutup",
      "",
    ],
    [
      "Tanpa namaKasir A · Kopi Senja · Bintaro",
      "Rab, 16 Des",
      "07.30–16.15 WIB",
      "—",
      "Ditutup",
      "",
    ],
  ]);
  expect(shiftsIn(asked)).toEqual([`/api/shifts?${week}&limit=50`]);
  const shiftTab = screen.getByRole("link", { name: "Shift" });
  expect(shiftTab).toHaveAttribute("aria-current", "page");
  expect(shiftTab.previousElementSibling).toHaveTextContent("Tutup hari");
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).not.toBeInTheDocument();
});

test("the shifts of one outlet do not repeat its name", async () => {
  const { asked } = openShifts(`${path}?outletId=${bintaro.id}`);

  const rows = await findRows();

  expect(rows.map((row) => row.slice(0, 3))).toEqual([
    ["Sari LestariKasir B", "Sab, 19 Des", "Sejak 15.05"],
    ["Budi SantosoKasir A", "Sab, 19 Des", "07.02–15.10"],
    ["Tanpa namaKasir A", "Rab, 16 Des", "07.30–16.15"],
  ]);
  expect(shiftsIn(asked)).toEqual([
    `/api/shifts?${week}&outletId=${bintaro.id}&limit=50`,
  ]);
});

test("one outlet in another time zone names its zone", async () => {
  openShifts(`${path}?outletId=${denpasar.id}`);

  expect((await findRows()).map((row) => row.slice(0, 3))).toEqual([
    [
      "Made WirawanKasir Depan",
      "Jum, 18 Des",
      "16.00–00.30 WITADitutup 19 Des",
    ],
  ]);
});

test("a shift of an outlet that is not in the list yet has no hours", async () => {
  openShifts(path, { shifts: [{ ...budisShift, outletId: "new" }] });

  expect((await findRows())[0].slice(0, 3)).toEqual([
    "Budi SantosoKasir A",
    "Sab, 19 Des",
    "—",
  ]);
});

test("the filter picks the shifts with a difference or without one", async () => {
  const { user, router, asked } = openShifts(
    `${path}?from=2026-12-01&to=2026-12-19`,
  );
  const dates = "businessDateFrom=2026-12-01&businessDateTo=2026-12-19";
  const findDifferences = async () =>
    (await findRows()).map(([, , , difference]) => difference);
  await findRows();

  await choose(user, "Selisih kas", "Ada selisih");
  await waitFor(async () =>
    expect(await findDifferences()).toEqual(["−Rp 20.000", "+Rp 5.000"]),
  );
  expect(router.state.location.search).toEqual({
    from: "2026-12-01",
    to: "2026-12-19",
    difference: "some",
  });

  await choose(user, "Selisih kas", "Kas cocok");
  await waitFor(async () => expect(await findDifferences()).toEqual(["Rp 0"]));

  await choose(user, "Selisih kas", "Semua shift");
  await waitFor(async () => expect(await findRows()).toHaveLength(5));
  expect(router.state.location.search).toEqual({
    from: "2026-12-01",
    to: "2026-12-19",
  });
  expect(shiftsIn(asked)).toEqual([
    `/api/shifts?${dates}&limit=50`,
    `/api/shifts?${dates}&hasCashDifference=true&limit=50`,
    `/api/shifts?${dates}&hasCashDifference=false&limit=50`,
  ]);
});

test("the filter comes from the address and stays with another outlet", async () => {
  const { user, router, asked } = openShifts(`${path}?difference=some`);
  expect(await findRows()).toHaveLength(2);
  expect(shiftsIn(asked)).toEqual([
    `/api/shifts?${week}&hasCashDifference=true&limit=50`,
  ]);

  await choose(user, "Outlet", "Kopi Senja · Denpasar");

  await waitFor(async () => expect(await findRows()).toHaveLength(1));
  expect(router.state.location.search).toEqual({
    outletId: denpasar.id,
    difference: "some",
  });
});

test("nonsense in the address is left out", async () => {
  const { router, asked } = openShifts(`${path}?difference=all`);

  expect(await findRows()).toHaveLength(5);
  expect(router.state.location.search).toEqual({});
  expect(shiftsIn(asked)).toEqual([`/api/shifts?${week}&limit=50`]);
});

const manyShifts = Array.from({ length: 70 }, (_, index) => ({
  ...budisShift,
  id: `shift ${index}`,
}));

test("the shifts come fifty at a time, and stay when the next ones fail", async () => {
  const { user, asked } = openShifts(`${path}?difference=some`, {
    shifts: manyShifts,
  });
  expect(await findRows()).toHaveLength(50);
  let isBroken = true;
  apiServer.use(
    http.get("/api/shifts", () =>
      isBroken ? fail(400, "E-100011") : undefined,
    ),
  );

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));

  expect(await screen.findByText("Belum bisa dimuat.")).toBeInTheDocument();
  expect(await findRows()).toHaveLength(50);
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await waitFor(async () => expect(await findRows()).toHaveLength(70));
  expect(screen.getByText("Semua sudah tampil")).toHaveFocus();
  expect(shiftsIn(asked).at(-1)).toBe(
    `/api/shifts?${week}&hasCashDifference=true&limit=50&cursor=50`,
  );
});

test("the table is busy until the shifts come", async () => {
  const { released, release } = hold();
  openShifts(path);
  apiServer.use(
    http.get("/api/shifts", async () => {
      await released;
      return undefined;
    }),
  );

  expect(await screen.findByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  release();

  expect(await findRows()).toHaveLength(5);
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "false");
});

test("dates without a shift offer other dates", async () => {
  const { user } = openShifts(path, { shifts: [] });

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada shift di rentang ini",
    }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Ubah tanggal" }));
  expect(
    await screen.findByRole("button", { name: "Hari ini" }),
  ).toBeInTheDocument();
});

test("no shift with the filter offers all of them, and shows no empty list meanwhile", async () => {
  const { user, router } = openShifts(`${path}?difference=some`, {
    shifts: [sarisShift],
  });
  const heading = { name: "Tidak ada shift yang sesuai" };
  expect(await screen.findByRole("heading", heading)).toBeInTheDocument();
  expect(
    screen.getByText(
      "Shift yang masih buka atau ditutup tanpa hitungan kas tidak ikut di filter ini.",
    ),
  ).toBeInTheDocument();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/shifts", async () => {
      await released;
      return undefined;
    }),
  );

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  await waitFor(() =>
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true"),
  );
  expect(screen.queryByRole("heading", heading)).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Laporan" })).toHaveFocus();
  release();
  expect(await findRows()).toHaveLength(1);
  expect(router.state.location.search).toEqual({});
});

test("when the shifts do not come the page says so and asks again", async () => {
  let isBroken = true;
  const { user } = openShifts(path);
  apiServer.use(
    http.get("/api/shifts", () =>
      isBroken ? fail(400, "E-100008") : undefined,
    ),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Daftar shift belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(5);
});

test("a shift that is closed here is closed in the list, with the filter still there", async () => {
  let shifts = shiftList;
  const address = `${path}?outletId=${bintaro.id}`;
  const { user, router } = openShifts(address, { shift: openShiftReport() });
  const closed = {
    ...sarisShift,
    status: "closed" as const,
    closedAt: "2026-12-20T07:32:00.000Z",
    closedBy: sarisShift.openedBy,
    closeSource: "back_office" as const,
    forceCloseNote: "Tablet rusak",
    countedCash: 834_000,
    cashDifference: -1_000,
  };
  apiServer.use(
    http.get("/api/shifts", () => ok(shifts, { hasMore: false })),
    http.post("/api/shifts/:shiftId/close", () => {
      shifts = [closed, ...shiftList.slice(1)];
      const { cashBreakdown, tenderTotals } = openShiftReport();
      return ok({ shift: closed, cashBreakdown, tenderTotals });
    }),
  );
  await user.click(await screen.findByRole("link", { name: "Sari Lestari" }));
  expect(router.state.location.pathname).toBe(`${path}/${sarisShift.id}`);
  await user.click(
    await screen.findByRole("button", { name: "Tutup shift dari sini" }),
  );
  const dialog = within(await screen.findByRole("dialog"));
  await user.type(dialog.getByRole("textbox", { name: /Alasan/ }), "Rusak");
  await user.click(dialog.getByRole("button", { name: "Tutup shift" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  router.history.back();

  await waitFor(async () =>
    expect((await findRows())[0].slice(2, 5)).toEqual([
      "15.05–14.32Ditutup 20 Des",
      "−Rp 1.000",
      "Ditutup",
    ]),
  );
  expect(router.state.location.href).toBe(address);
});

test("a role that may see only shifts starts here from the sidebar", async () => {
  const { user, router } = openShifts("/", {
    user: { permissions: ["outlets.view", "shifts.view"] },
  });

  await user.click(await screen.findByRole("link", { name: "Laporan" }));

  await findRows();
  expect(router.state.location.pathname).toBe(path);
  const tabs = within(
    screen.getByRole("navigation", { name: "Bagian laporan" }),
  );
  expect(tabs.getAllByRole("link").map(textOf)).toEqual(["Shift"]);
});

test("a role that may not see shifts has no tab and no page", async () => {
  const { asked, untilIdle } = openShifts(path, {
    user: { permissions: without("shifts.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(shiftsIn(asked)).toEqual([]);
});
