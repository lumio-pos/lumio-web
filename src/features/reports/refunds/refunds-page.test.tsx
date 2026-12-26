import { act, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { RefundSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { openReceipt } from "../../../testing/open-receipt.ts";
import { openRefunds } from "../../../testing/open-refunds.ts";
import { bintaro, denpasar } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { refundSummary } from "../../../testing/refunds.ts";
import { sale, saturdaySales } from "../../../testing/transactions.ts";

const saturday = `/reports/refunds?outletId=${bintaro.id}&from=2026-12-19&to=2026-12-19`;
const saturdayParams = `businessDateFrom=2026-12-19&businessDateTo=2026-12-19&outletId=${bintaro.id}`;
const week = "businessDateFrom=2026-12-14&businessDateTo=2026-12-20";

const refundsIn = (asked: string[]) =>
  asked.filter((address) => address.startsWith("/api/refunds"));

/** The texts of the rows, once the refunds are there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}

const findAmounts = async () => (await findRows()).map((row) => row[4]);

const choose = async (
  { click }: ReturnType<typeof openRefunds>["user"],
  label: string,
  option: string,
) => {
  await click(screen.getByRole("button", { name: new RegExp(`${label}$`) }));
  await click(await screen.findByRole("option", { name: option }));
};

const notFound = { name: "Refund tidak ditemukan" };

test("lists the refunds of a day, and each leads to the receipt of its sale", async () => {
  const { user, router, asked } = openRefunds(saturday);

  expect(await findRows()).toEqual([
    [
      "21.10",
      "Sari Lestari",
      "Salah input kasirPerlu dicekjumlah item melebihi sisanya dan total tidak cocok",
      "Tunai",
      "−Rp 57.000",
      "",
    ],
    [
      "19.58",
      "Rina Wijaya",
      "Kualitas buruk",
      "Kartu di mesin EDC",
      "−Rp 28.000",
      "",
    ],
    // Only free items went back.
    ["15.03", "Budi Santoso", "Item salah", "Tunai", "Rp 0", ""],
  ]);
  expect(refundsIn(asked)).toEqual([`/api/refunds?${saturdayParams}&limit=50`]);
  const tabs = within(
    screen.getByRole("navigation", { name: "Bagian laporan" }),
  );
  expect(tabs.getByRole("link", { name: "Refund" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(tabs.getAllByRole("link").map(textOf).slice(2, 4)).toEqual([
    "Transaksi",
    "Refund",
  ]);
  expect(
    screen.queryByRole("button", { name: "Unduh CSV" }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole("cell", { name: "Item salah" }));

  await waitFor(() =>
    expect(router.state.location.pathname).toBe(
      `/reports/transactions/${saturdaySales[6].id}`,
    ),
  );
});

test("over several days and outlets a row has its date, its outlet and the clock there", async () => {
  const { asked } = openRefunds("/reports/refunds");

  const rows = await findRows();

  expect(rows.map(([time]) => time)).toEqual([
    // It is another date there already.
    "20 Des, 00.30 WITAKopi Senja · Denpasar",
    "19 Des, 21.10 WIBKopi Senja · Bintaro",
    "19 Des, 19.58 WIBKopi Senja · Bintaro",
    "19 Des, 15.03 WIBKopi Senja · Bintaro",
    "18 Des, 12.20 WIBKopi Senja · Bintaro",
  ]);
  expect(refundsIn(asked)).toEqual([`/api/refunds?${week}&limit=50`]);
});

test("one outlet in another time zone has the clock there and no name", async () => {
  openRefunds(`/reports/refunds?outletId=${denpasar.id}`);

  const [[time]] = await findRows();

  expect(time).toBe("20 Des, 00.30 WITA");
});

test("the filters go to the API and to the address, and one button takes them away", async () => {
  const { user, router, asked } = openRefunds(saturday);
  await findRows();

  await choose(user, "Metode", "Tunai");
  await waitFor(async () =>
    expect(await findAmounts()).toEqual(["−Rp 57.000", "Rp 0"]),
  );
  expect(refundsIn(asked).at(-1)).toBe(
    `/api/refunds?${saturdayParams}&tenderKind=cash&limit=50`,
  );
  await choose(user, "Alasan", "Item salah");
  await waitFor(async () => expect(await findAmounts()).toEqual(["Rp 0"]));
  expect(refundsIn(asked).at(-1)).toBe(
    `/api/refunds?${saturdayParams}&reason=wrong_item&tenderKind=cash&limit=50`,
  );
  expect(router.state.location.search).toEqual({
    outletId: bintaro.id,
    from: "2026-12-19",
    to: "2026-12-19",
    reason: "wrong_item",
    method: "cash",
  });

  await choose(user, "Metode", "Transfer bank");
  expect(await screen.findByRole("heading", notFound)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(await findRows()).toHaveLength(3);
  expect(router.state.location.search).toEqual({
    outletId: bintaro.id,
    from: "2026-12-19",
    to: "2026-12-19",
  });
  expect(screen.getByRole("heading", { name: "Laporan" })).toHaveFocus();
});

test("another outlet and other dates keep the reason and the method", async () => {
  const { user, asked } = openRefunds(
    `${saturday}&reason=customer_returned&method=bank_transfer`,
  );
  await screen.findByRole("heading", notFound);
  expect(refundsIn(asked)).toEqual([
    `/api/refunds?${saturdayParams}&reason=customer_returned&tenderKind=bank_transfer&limit=50`,
  ]);

  await choose(user, "Outlet", "Semua outlet");
  await user.click(screen.getByRole("button", { name: /Tanggal$/ }));
  await user.click(await screen.findByRole("button", { name: "Hari ini" }));

  expect(await findAmounts()).toEqual(["−Rp 125.000"]);
  expect(refundsIn(asked).at(-1)).toBe(
    "/api/refunds?businessDateFrom=2026-12-20&businessDateTo=2026-12-20&reason=customer_returned&tenderKind=bank_transfer&limit=50",
  );
});

test("a filter that nobody knows is left out of the address", async () => {
  const { router, asked } = openRefunds(`${saturday}&reason=1&method=gold`);

  expect(await findRows()).toHaveLength(3);
  expect(router.state.location.search).not.toHaveProperty("reason");
  expect(refundsIn(asked)).toEqual([`/api/refunds?${saturdayParams}&limit=50`]);
});

test("a reason, a kind and a flag of a newer API are shown", async () => {
  openRefunds(saturday, {
    refunds: [
      refundSummary("0601", "12:58", {
        reason: "recall" as RefundSummary["reason"],
        kind: "wallet" as RefundSummary["kind"],
        tenderName: "Dompet",
        flags: ["new_flag" as RefundSummary["flags"][number]],
      }),
    ],
  });

  const [row] = await findRows();

  expect(row.slice(2, 4)).toEqual([
    "Alasan baru (recall)Perlu dicekmasalah lain",
    "Dompet",
  ]);
});

const manyRefunds = Array.from({ length: 70 }, (_, index) =>
  refundSummary(String(1000 + index), "12:58"),
);

test("the refunds come fifty at a time, and stay when the next do not come", async () => {
  let isBroken = true;
  const { user, asked } = openRefunds(saturday, { refunds: manyRefunds });
  expect(await findRows()).toHaveLength(50);
  apiServer.use(
    http.get("/api/refunds", () =>
      isBroken ? fail(400, "E-100011") : undefined,
    ),
  );

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));

  expect(await screen.findByText("Belum bisa dimuat.")).toBeInTheDocument();
  expect(await findRows()).toHaveLength(50);
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await waitFor(async () => expect(await findRows()).toHaveLength(70));
  expect(screen.getByText("Semua sudah tampil")).toBeInTheDocument();
  expect(refundsIn(asked).at(-1)).toBe(
    `/api/refunds?${saturdayParams}&limit=50&cursor=50`,
  );
});

test("the table is busy until the refunds are there, also after an empty list", async () => {
  const { user } = openRefunds(`${saturday}&method=bank_transfer`);
  const isBusy = (value: string) =>
    waitFor(() =>
      expect(screen.getByRole("table")).toHaveAttribute("aria-busy", value),
    );
  await isBusy("true");
  await screen.findByRole("heading", notFound);
  await isBusy("false");
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/refunds", async () => {
      await released;
      return undefined;
    }),
  );

  await choose(user, "Metode", "Semua metode");

  await isBusy("true");
  expect(screen.queryByRole("heading", notFound)).not.toBeInTheDocument();
  release();
  expect(await findRows()).toHaveLength(3);
  await isBusy("false");
});

test("dates without a refund offer other dates", async () => {
  const { user } = openRefunds(saturday, { refunds: [] });

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada refund di rentang ini",
    }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Ubah tanggal" }));
  expect(
    await screen.findByRole("button", { name: "Hari ini" }),
  ).toBeInTheDocument();
});

test("when the refunds do not come the page says so and asks again", async () => {
  let isBroken = true;
  const { user } = openRefunds(saturday);
  apiServer.use(
    http.get("/api/refunds", () =>
      isBroken ? fail(400, "E-100008") : undefined,
    ),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Daftar refund belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(3);
});

test("a role that may not see sales has no tab and no page", async () => {
  const { asked, untilIdle } = openRefunds(saturday, {
    user: { permissions: without("sales.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(refundsIn(asked)).toEqual([]);
});

test("a refund that is made here is in the list at once", async () => {
  const page = openReceipt({ url: saturday });
  const { user, router, stored } = page;
  apiServer.use(
    http.get("/api/refunds", () =>
      ok([...stored.values()], { hasMore: false }),
    ),
  );
  await screen.findByRole("heading", {
    name: "Belum ada refund di rentang ini",
  });
  await act(() =>
    router.navigate({
      to: "/reports/transactions/$saleId",
      params: { saleId: sale().id },
    }),
  );
  await user.click(await screen.findByRole("button", { name: "Refund" }));
  await screen.findByText("Total refund");
  await user.click(screen.getByRole("checkbox", { name: /^Croissant/ }));
  await choose(user, "Stok", "Buang, sudah dibuat");
  await choose(user, "Alasan", "Kualitas buruk");
  await user.click(screen.getByRole("button", { name: /Refund\sRp/ }));
  await waitFor(() => expect(stored.size).toBe(1));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  act(() => router.history.back());

  // The list is less than a minute old, so only the refund has it read again.
  await waitFor(async () =>
    expect(await findAmounts()).toEqual(["−Rp 28.000"]),
  );
});
