import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { findChart, openHome, textOf } from "../../testing/open-home.tsx";
import { bintaro, denpasar, kemang } from "../../testing/outlets.ts";
import { salesRow } from "../../testing/sales.ts";

const SALES = "/api/reports/sales-summary";

/** The spoken names of the bars, once they are there. */
async function findBars() {
  const chart = await findChart();
  await within(chart).findByText(/^Total/);
  return within(chart)
    .getAllByRole("button")
    .map((bar) => bar.getAttribute("aria-label")?.replaceAll("\u00a0", " "));
}

test("shows the net sales of the last seven days", async () => {
  openHome();

  expect(await findBars()).toEqual([
    "Senin, 14 Des: Rp 3.420.000",
    "Selasa, 15 Des: Rp 3.180.000",
    "Rabu, 16 Des: Rp 3.530.000",
    "Kamis, 17 Des: Rp 3.310.000",
    "Jumat, 18 Des: Rp 4.030.000",
    "Sabtu, 19 Des: Rp 5.250.000",
    "Minggu, 20 Des: Rp 4.865.000",
  ]);
  expect(await findChart()).toHaveTextContent(/Total Rp\s27\.585\.000/);
});

test("adds up outlets by the distance from their own today", async () => {
  // Half past eleven at night in Jakarta, half past midnight in Makassar.
  openHome({
    outlets: [bintaro, denpasar],
    report: {
      dataAsOf: "2026-12-20T16:30:00.000Z",
      rows: [
        salesRow(bintaro, "2026-12-20", { salesCount: 1, totalAmount: 1_000 }),
        salesRow(denpasar, "2026-12-20", { salesCount: 1, totalAmount: 20 }),
        salesRow(denpasar, "2026-12-21", { salesCount: 1, totalAmount: 300 }),
      ],
    },
  });

  expect((await findBars()).slice(-2)).toEqual([
    "Sabtu, 19 Des: Rp 20",
    "Minggu, 20 Des: Rp 1.300",
  ]);
});

test("a day with more refunds than sales is below zero", async () => {
  openHome({
    outlets: [kemang],
    report: {
      rows: [salesRow(kemang, "2026-12-20", { refundAmount: 54_000 })],
    },
  });

  expect((await findBars()).at(-1)).toBe("Minggu, 20 Des: −Rp 54.000");
  expect(await findChart()).toHaveTextContent(/Total −Rp\s54\.000/);
  expect(await findChart()).toHaveTextContent("Hari ini masih berjalan.");
});

test("says so when nothing was sold in seven days", async () => {
  openHome({ report: {} });

  expect(await findBars()).toHaveLength(7);
  const chart = await findChart();
  expect(chart).toHaveTextContent("Belum ada penjualan 7 hari terakhir.");
  expect(chart).not.toHaveTextContent("Hari ini masih berjalan.");
});

test("a sale that was paid back in full is a sale all the same", async () => {
  openHome({
    outlets: [kemang],
    report: {
      rows: [
        salesRow(kemang, "2026-12-20", {
          salesCount: 1,
          totalAmount: 25_000,
          refundAmount: 25_000,
        }),
      ],
    },
  });

  expect((await findBars()).at(-1)).toBe("Minggu, 20 Des: Rp 0");
  expect(await findChart()).toHaveTextContent("Hari ini masih berjalan.");
});

test("is busy until the sales are there", async () => {
  const { released, release } = hold();
  const { answerSales } = openHome();
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );
  const chart = await findChart();

  expect(chart).toHaveAttribute("aria-busy", "true");
  expect(within(chart).queryByRole("button")).not.toBeInTheDocument();

  release();
  await findBars();

  expect(chart).toHaveAttribute("aria-busy", "false");
});

test("keeps its button and the focus while it tries again", async () => {
  const { user, answerSales } = openHome();
  apiServer.use(http.get(SALES, () => fail(400, "E-100008")));

  const failure = "Penjualan belum bisa dibuka";
  const heading = await screen.findByRole("heading", {
    level: 3,
    name: failure,
  });
  const chart = await findChart();
  expect(chart).toContainElement(heading);
  expect(chart).toHaveAttribute("aria-busy", "false");
  expect(textOf(chart)).not.toContain("Total");
  // The date of the browser, because no report tells the time of the server.
  expect(screen.getByText("Minggu, 20 Des 2026")).toBeInTheDocument();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  const retry = screen.getByRole("button", { name: "Coba lagi" });
  expect(retry).toHaveAccessibleDescription(failure);
  const { released, release } = hold();
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );
  await user.click(retry);

  expect(await within(retry).findByLabelText("Memuat")).toBeInTheDocument();
  expect(retry).toHaveFocus();
  expect(heading).toBeInTheDocument();

  release();
  await findBars();

  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Penjualan bersih 7 hari terakhir" }),
    ).toHaveFocus(),
  );
});
