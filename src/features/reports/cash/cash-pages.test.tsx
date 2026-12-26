import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { CashMovementReason } from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { cashRecord } from "../../../testing/cash.ts";
import { openCash } from "../../../testing/open-cash.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { bintaro, denpasar } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";

const url = "/reports/cash";
const week = "from=2026-12-14&to=2026-12-20";

/** The texts of the rows, once they are there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}
const recordsAsked = (asked: string[]) =>
  asked
    .filter((address) => address.startsWith("/api/reports/cash-movements"))
    .map((address) =>
      Object.fromEntries(new URL(address, "http://localhost").searchParams),
    );

/** The reason, and not the tab of the same name. */
const findExpenses = async () =>
  within(await screen.findByRole("table")).findByRole("link", {
    name: "Biaya toko",
  });

test("shows what went in and out for each reason, and the sums", async () => {
  openCash(url);

  expect(await findRows()).toEqual([
    ["Biaya toko5 catatan", "Rp 80.000", "Rp 190.000", "−Rp 110.000", ""],
    ["Setor ke bank1 catatan", "Rp 0", "Rp 1.500.000", "−Rp 1.500.000", ""],
    ["Tambah uang kembalian1 catatan", "Rp 500.000", "Rp 0", "Rp 500.000", ""],
    ["Tanpa alasan1 catatan", "Rp 0", "Rp 10.000", "−Rp 10.000", ""],
    ["Total8 catatan", "Rp 580.000", "Rp 1.700.000", "−Rp 1.120.000", ""],
  ]);
  expect(
    screen.getByText("Data per 14.32 WIB · refund tunai tidak termasuk"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Unduh CSV/ }),
  ).not.toBeInTheDocument();
});

test("a press on a reason shows its records, the newest first", async () => {
  const { user, router, asked } = openCash(url);

  await user.click(await findExpenses());

  expect(await screen.findByText("5 catatan")).toBeInTheDocument();
  expect(await findRows()).toEqual([
    [
      "19 Des, 11.20 WIB",
      "Kopi Senja · Bintaro",
      "Beli es batu 2 karung",
      "Budi Santoso",
      "−Rp 35.000",
    ],
    [
      "19 Des, 00.30 WITAHari bisnis 18 Des",
      "Kopi Senja · Denpasar",
      "Kantong plastik",
      "Sari Lestari",
      "−Rp 25.000",
    ],
    [
      "17 Des, 11.25 WIB",
      "Kopi Senja · Bintaro",
      "Parkir",
      "Budi Santoso",
      "+Rp 80.000",
    ],
    [
      "17 Des, 11.20 WIB",
      "Kopi Senja · Bintaro",
      "Parkir",
      "Budi Santoso",
      "−Rp 80.000",
    ],
    [
      "16 Des, 11.20 WIB",
      "Kopi Senja · Bintaro",
      "Galon 2 buah",
      "Budi Santoso",
      "−Rp 50.000",
    ],
  ]);
  expect(router.state.location.search).toEqual({
    from: "2026-12-14",
    to: "2026-12-20",
    reason: "expense",
  });
  expect(recordsAsked(asked)).toEqual([
    {
      businessDateFrom: "2026-12-14",
      businessDateTo: "2026-12-20",
      reason: "expense",
      sort: "-createdAt",
      page: "1",
      pageSize: "50",
    },
  ]);
  expect(
    screen.getByRole("heading", { name: "Laporan", level: 1 }),
  ).toHaveFocus();
});

test("the button of the reason leads back to all of them", async () => {
  const { user, router } = openCash(`${url}?${week}&reason=bank_deposit`);

  const button = await screen.findByRole("button", { name: "Setor ke bank" });
  expect(button).toHaveAccessibleDescription("Kembali ke semua alasan");
  await user.click(button);

  expect(await findExpenses()).toBeInTheDocument();
  expect(router.state.location.search).toEqual({
    from: "2026-12-14",
    to: "2026-12-20",
  });
});

test("the records of one outlet have no column for it", async () => {
  openCash(`${url}?${week}&reason=expense&outletId=${denpasar.id}`);

  expect(await findRows()).toEqual([
    [
      "19 Des, 00.30 WITAHari bisnis 18 Des",
      "Kantong plastik",
      "Sari Lestari",
      "−Rp 25.000",
    ],
  ]);
});

const manyRecords = (reason: CashMovementReason | null, count: number) =>
  Array.from({ length: count }, (_, index) =>
    cashRecord(index + 1, {
      reason,
      note: `Catatan ${index + 1}`,
      createdAt: new Date(
        Date.parse("2026-12-19T01:00:00.000Z") + index * 60_000,
      ).toISOString(),
    }),
  );

test.each([
  { reason: "expense", stored: "expense" as const },
  { reason: "none", stored: null },
])("pages the records of $reason", async ({ reason, stored }) => {
  const { user, router } = openCash(`${url}?${week}&reason=${reason}`, {
    records: [
      ...manyRecords(stored, 52),
      cashRecord(99, { reason: "other", note: "Yang lain" }),
    ],
  });

  expect(await screen.findByText("Catatan 52")).toBeInTheDocument();
  expect(await screen.findAllByRole("rowheader")).toHaveLength(50);
  expect(screen.getByText("Menampilkan 1–50 dari 52")).toBeInTheDocument();
  expect(screen.queryByText("Yang lain")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));

  expect(
    await screen.findByText("Menampilkan 51–52 dari 52"),
  ).toBeInTheDocument();
  expect(await screen.findByText("Catatan 1")).toBeInTheDocument();
  expect(screen.getAllByRole("rowheader")).toHaveLength(2);
  expect(router.state.location.search).toMatchObject({ reason, page: 2 });
});

test("a page after the last one leads to the last one", async () => {
  const { router } = openCash(`${url}?${week}&reason=expense&page=4`);

  expect(await screen.findByText("Galon 2 buah")).toBeInTheDocument();
  expect(router.state.location.search).not.toHaveProperty("page", 4);
});

test("a record without a note, a name or a reason is still shown", async () => {
  openCash(`${url}?${week}&reason=none&outletId=${bintaro.id}`);

  expect(await findRows()).toEqual([
    ["20 Des, 11.20", "—", "Tanpa nama", "−Rp 10.000"],
  ]);
});

test("a record that moves to the next page during the read counts once", async () => {
  const all = manyRecords(null, 201);
  openCash(`${url}?${week}&reason=none`);
  apiServer.use(
    http.get("/api/reports/cash-movements", ({ request }) =>
      new URL(request.url).searchParams.get("page") === "1"
        ? ok(all.slice(0, 200), { total: 201 })
        : ok(all.slice(199), { total: 202 }),
    ),
  );

  expect(await screen.findByText("201 catatan")).toBeInTheDocument();
  expect(screen.getAllByText("Catatan 200")).toHaveLength(1);
});

test.each([
  {
    outlets: undefined,
    hint: "Pilih satu outlet atau tanggal yang lebih pendek.",
  },
  { outlets: [bintaro], hint: "Pilih tanggal yang lebih pendek." },
])("too many records without a reason: $hint", async ({ outlets, hint }) => {
  const { asked } = openCash(`${url}?${week}&reason=none`, {
    outlets,
    records: manyRecords("expense", 4001),
  });

  expect(
    await screen.findByRole("heading", { name: "Rentang ini terlalu besar" }),
  ).toBeInTheDocument();
  expect(screen.getByText(hint)).toBeInTheDocument();
  expect(recordsAsked(asked)).toHaveLength(1);
});

test("a reason of a newer API has a name and its records", async () => {
  const reason = "petty_cash" as CashMovementReason;
  const { user, asked } = openCash(url);
  apiServer.use(
    http.get("/api/reports/cash-summary", () =>
      ok({
        businessDateFrom: "2026-12-14",
        businessDateTo: "2026-12-20",
        dataAsOf: "2026-12-20T07:32:00.000Z",
        rows: [
          {
            reason,
            payInCount: 0,
            payInAmount: 0,
            payOutCount: 1,
            payOutAmount: 5000,
            netAmount: -5000,
          },
        ],
      }),
    ),
  );

  await user.click(
    await screen.findByRole("link", { name: "Alasan baru (petty_cash)" }),
  );

  expect(
    await screen.findByRole("button", { name: "Alasan baru (petty_cash)" }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(recordsAsked(asked)).toMatchObject([{ reason: "petty_cash" }]),
  );
});

test("dates without a record say so", async () => {
  const { user } = openCash(url, { records: [] });

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada catatan kas di rentang ini",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Ubah tanggal" }));
  expect(
    await screen.findByRole("button", { name: "Bulan ini" }),
  ).toBeInTheDocument();
});

test("a list of records that cannot be read can be asked for again", async () => {
  let isBroken = true;
  const { user } = openCash(`${url}?${week}&reason=expense`);
  apiServer.use(
    http.get("/api/reports/cash-movements", () =>
      isBroken ? fail(400, "E-100008") : undefined,
    ),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Catatan kas belum bisa dibuka",
    }),
  ).toBeInTheDocument();

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await screen.findByText("Galon 2 buah")).toBeInTheDocument();
});

test("without reports.view there is no tab, no page and no request", async () => {
  const { asked, untilIdle } = openCash(url, {
    user: { permissions: without("reports.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((each) => each.startsWith("/api/reports/cash"))).toEqual(
    [],
  );
});

test("the tab Kas shows only with reports.view", async () => {
  openCash("/reports/transactions", {
    user: {
      permissions: without("reports.view", "staff.view", "devices.view"),
    },
  });

  const tabs = within(
    await screen.findByRole("navigation", { name: "Bagian laporan" }),
  );
  expect(tabs.getByRole("link", { name: "Transaksi" })).toBeInTheDocument();
  expect(tabs.queryByRole("link", { name: "Kas" })).not.toBeInTheDocument();
});
