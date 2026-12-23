import { screen } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { findChart, openHome, textOf } from "../../testing/open-home.tsx";
import { bintaro, denpasar, kemang } from "../../testing/outlets.ts";
import { salesRow } from "../../testing/sales.ts";

const SALES = "/api/reports/sales-summary";

/** The three lines of each tile, once the figures are there. */
async function findTiles() {
  await screen.findByText(/^Total/);
  return screen
    .getAllByRole("term")
    .map((label) => [...label.parentElement!.children].map(textOf));
}

test("shows the sales of today with those of a week ago", async () => {
  openHome();

  expect(await findTiles()).toEqual([
    ["Penjualan bersih hari ini", "Rp 4.865.000", "Minggu lalu Rp 4.339.980"],
    ["Transaksi", "186", "Minggu lalu 171"],
    ["Rata-rata per transaksi", "Rp 26.156", "Minggu lalu Rp 25.380"],
    ["Refund", "Rp 54.000", "Minggu lalu Rp 0"],
  ]);
});

test("an amount can break after its currency when the tile is too narrow", async () => {
  openHome();
  await findTiles();

  const withItsBlanks = { normalizer: (text: string) => text };
  expect(screen.getByText("Rp 4.865.000", withItsBlanks)).toBeInTheDocument();
});

test("a refund of an older sale can bring the day below zero", async () => {
  openHome({
    outlets: [denpasar],
    report: {
      // Monday has started in Makassar.
      dataAsOf: "2026-12-20T16:30:00.000Z",
      rows: [
        salesRow(denpasar, "2026-12-14", {
          salesCount: 3,
          totalAmount: 50_000,
        }),
        salesRow(denpasar, "2026-12-21", { refundAmount: 54_000 }),
      ],
    },
  });

  expect(await findTiles()).toEqual([
    ["Penjualan bersih hari ini", "-Rp 54.000", "Senin lalu Rp 50.000"],
    ["Transaksi", "0", "Senin lalu 3"],
    ["Rata-rata per transaksi", "Rp 0", "Senin lalu Rp 16.667"],
    ["Refund", "Rp 54.000", "Senin lalu Rp 0"],
  ]);
});

test("names the weekday of the outlet that is furthest behind", async () => {
  openHome({
    outlets: [bintaro, denpasar],
    report: {
      // Still Sunday in Jakarta, already Monday in Makassar.
      dataAsOf: "2026-12-20T16:30:00.000Z",
      rows: [
        salesRow(bintaro, "2026-12-13", { totalAmount: 1_000 }),
        salesRow(denpasar, "2026-12-14", { totalAmount: 20 }),
      ],
    },
  });

  expect((await findTiles())[0].at(-1)).toBe("Minggu lalu Rp 1.020");
});

test("an outlet without any sale in the report has nothing to compare with", async () => {
  openHome({
    outlets: [kemang],
    report: {
      rows: [salesRow(denpasar, "2026-12-20", { totalAmount: 865_000 })],
    },
  });

  expect(await findTiles()).toEqual([
    ["Penjualan bersih hari ini", "Rp 0", "Belum ada penjualan"],
    ["Transaksi", "0", "Belum ada penjualan"],
    ["Rata-rata per transaksi", "Rp 0", "Belum ada penjualan"],
    ["Refund", "Rp 0", "Belum ada penjualan"],
  ]);
});

test("shows its labels at once, and goes away when the sales fail", async () => {
  const { released, release } = hold();
  openHome();
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return fail(400, "E-100008");
    }),
  );
  await findChart();

  expect(screen.getAllByRole("term").map(textOf)).toEqual([
    "Penjualan bersih hari ini",
    "Transaksi",
    "Rata-rata per transaksi",
    "Refund",
  ]);

  release();
  await screen.findByRole("button", { name: "Coba lagi" });

  expect(screen.queryByRole("term")).not.toBeInTheDocument();
});
