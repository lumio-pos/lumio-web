import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openCash } from "../../testing/open-cash.ts";
import { openDayClose } from "../../testing/open-day-close.ts";
import { openRefunds } from "../../testing/open-refunds.ts";
import { openReport } from "../../testing/open-report.ts";
import { openShifts } from "../../testing/open-shifts.ts";
import { openTransactions } from "../../testing/open-transactions.ts";
import {
  bintaro,
  denpasar,
  kemang,
  outlet,
  sudirman,
} from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const findTotal = () => screen.findByRole("rowheader", { name: /^Total/ });
const reportsIn = (asked: string[]) =>
  asked.filter((address) => address.startsWith("/api/reports/"));

const queryDownload = () => screen.queryByRole("button", { name: /Unduh CSV/ });
const outletSelect = () => screen.getByRole("button", { name: /Outlet$/ });
const queryOutletSelect = () =>
  screen.queryByRole("button", { name: /Outlet$/ });

test("the sidebar leads to the page, and the tab is a link", async () => {
  const { user } = openReport("/");

  await user.click(await screen.findByRole("link", { name: "Laporan" }));

  expect(
    await screen.findByRole("heading", { name: "Laporan", level: 1 }),
  ).toBeInTheDocument();
  const tabs = within(
    screen.getByRole("navigation", { name: "Bagian laporan" }),
  );
  expect(tabs.getByRole("link", { name: "Penjualan" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("the choice of the outlet and the dates goes to the address", async () => {
  const { user, router, asked } = openReport("/reports");
  await findTotal();
  const entries = router.history.length;

  await user.click(outletSelect());
  await user.click(
    await screen.findByRole("option", { name: "Kopi Senja · Denpasar" }),
  );
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ outletId: denpasar.id }),
  );
  await user.click(await screen.findByRole("button", { name: /Tanggal$/ }));
  await user.click(await screen.findByRole("button", { name: "Bulan ini" }));
  await waitFor(() =>
    expect(router.state.location.search).toEqual({
      outletId: denpasar.id,
      from: "2026-12-01",
      to: "2026-12-20",
    }),
  );
  await findTotal();

  expect(router.history.length).toBe(entries);
  expect(reportsIn(asked).at(-1)).toBe(
    `/api/reports/sales-summary?businessDateFrom=2026-12-01&businessDateTo=2026-12-20&outletId=${denpasar.id}`,
  );
  expect(screen.getByRole("link", { name: "Penjualan" })).toHaveAttribute(
    "href",
    `/reports?outletId=${denpasar.id}&from=2026-12-01&to=2026-12-20`,
  );
});

test("the dates allow no more than a report can hold", async () => {
  const { user } = openReport("/reports");
  await findTotal();

  await user.click(screen.getByRole("button", { name: /Tanggal$/ }));

  expect(
    await screen.findByText(
      "Hari bisnis tiap outlet. Maksimal 93 hari dalam satu laporan.",
    ),
  ).toBeInTheDocument();
});

test("an archived outlet stands last and still has its report", async () => {
  const closed = outlet(sudirman.id, {
    name: "Kopi Senja · Ampera",
    isActive: false,
  });
  const { user, router } = openReport("/reports", {
    outlets: [closed, bintaro, kemang],
  });
  await findTotal();

  await user.click(outletSelect());
  const options = await screen.findAllByRole("option");
  expect(options.map(({ textContent }) => textContent)).toEqual([
    "Semua outlet",
    "Kopi Senja · Bintaro",
    "Kopi Senja · Kemang",
    "Kopi Senja · Ampera (diarsipkan)",
  ]);
  await user.click(options[3]);

  await waitFor(() =>
    expect(router.state.location.search).toEqual({ outletId: closed.id }),
  );
  await findTotal();
  expect(outletSelect()).toHaveTextContent("Kopi Senja · Ampera (diarsipkan)");
});

test("a person of one outlet has no choice", async () => {
  openReport("/reports", { outlets: [bintaro] });

  await findTotal();

  expect(queryOutletSelect()).not.toBeInTheDocument();
});

test("an outlet of others is refused, and nothing is asked", async () => {
  const { user, router, asked, untilIdle } = openReport(
    `/reports?outletId=${denpasar.id}`,
    { outlets: [bintaro, kemang] },
  );

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(reportsIn(asked)).toEqual([]);
  expect(queryDownload()).not.toBeInTheDocument();

  await user.click(outletSelect());
  await user.click(await screen.findByRole("option", { name: "Semua outlet" }));
  await findTotal();
  expect(router.state.location.search).toEqual({});
});

test("before the first outlet the page says what is missing", async () => {
  const { asked, untilIdle } = openReport("/reports", { outlets: [] });

  expect(
    await screen.findByRole("heading", { name: "Belum ada outlet" }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(reportsIn(asked)).toEqual([]);
  expect(queryDownload()).not.toBeInTheDocument();
});

test("the header and the tabs are there before the outlets are", async () => {
  openReport("/reports");
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/outlets", async () => {
      await released;
      return ok([bintaro, kemang], { total: 2 });
    }),
  );

  expect(
    await screen.findByRole("heading", { name: "Laporan", level: 1 }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Penjualan" })).toBeInTheDocument();
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(screen.getByText("Memuat")).toBeInTheDocument();
  expect(outletSelect()).toBeDisabled();
  release();
  await findTotal();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test.each([
  { part: "the report", address: "/api/reports/sales-summary" },
  { part: "the list of outlets", address: "/api/outlets" },
])(
  "when $part does not come the page says so and asks again",
  async ({ address }) => {
    let isBroken = true;
    const { user } = openReport("/reports");
    apiServer.use(
      http.get(address, () => (isBroken ? fail(400, "E-100008") : undefined)),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Laporan penjualan belum bisa dibuka",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Penjualan" })).toBeInTheDocument();

    isBroken = false;
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));

    await findTotal();
    expect(
      screen.getByRole("heading", { name: "Laporan", level: 1 }),
    ).toHaveFocus();
  },
);

test.each([
  {
    tab: "Penjualan",
    open: () => openReport("/reports"),
    address: "/api/reports/sales-summary",
    title: "Laporan penjualan belum bisa dibuka",
  },
  {
    tab: "Per produk",
    open: () => openReport("/reports/items"),
    address: "/api/reports/item-sales/totals",
    title: "Laporan produk belum bisa dibuka",
  },
  {
    tab: "Transaksi",
    open: () => openTransactions("/reports/transactions"),
    address: "/api/sales",
    title: "Daftar transaksi belum bisa dibuka",
  },
  {
    tab: "Refund",
    open: () => openRefunds("/reports/refunds"),
    address: "/api/refunds",
    title: "Daftar refund belum bisa dibuka",
  },
  {
    tab: "Tutup hari",
    open: () => openDayClose("/reports/day-close"),
    address: "/api/outlets/:outletId/day-close-reports",
    title: "Tutup hari belum bisa dibuka",
  },
  {
    tab: "Shift",
    open: () => openShifts("/reports/shifts"),
    address: "/api/shifts",
    title: "Daftar shift belum bisa dibuka",
  },
  {
    tab: "Kas",
    open: () => openCash("/reports/cash"),
    address: "/api/reports/cash-summary",
    title: "Laporan kas belum bisa dibuka",
  },
])(
  "$tab reads other dates after it could not read the first ones",
  async ({ open, address, title }) => {
    const { user } = open();
    apiServer.use(
      http.get(address, ({ request }) =>
        request.url.includes("businessDateFrom=2026-12-14")
          ? fail(400, "E-100005")
          : undefined,
      ),
    );
    expect(
      await screen.findByRole("heading", { name: title }),
    ).toBeInTheDocument();

    const dates = screen.getByRole("button", { name: /Tanggal$/ });
    await user.click(dates);
    await user.click(await screen.findByRole("button", { name: "Bulan ini" }));

    expect(await screen.findAllByRole("rowheader")).not.toHaveLength(0);
    expect(
      screen.queryByRole("heading", { name: title }),
    ).not.toBeInTheDocument();
    expect(dates).toHaveFocus();
  },
);

test.each([
  {
    missing: [
      "reports.view",
      "sales.view",
      "day-close-reports.view",
      "shifts.view",
      "expenses.manage",
    ] as const,
  },
  { missing: ["outlets.view"] as const },
])("without $missing there is no page and no request", async ({ missing }) => {
  const { asked, untilIdle } = openReport("/reports", {
    user: { permissions: without(...missing) },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(
    screen.queryByRole("link", { name: "Laporan" }),
  ).not.toBeInTheDocument();
  expect(reportsIn(asked)).toEqual([]);
});

test("a business that may only read has its reports", async () => {
  const { subscriptionStatus } = session();
  openReport("/reports", {
    user: {
      subscriptionStatus: {
        ...subscriptionStatus,
        state: "read_only",
        sellingAllowed: false,
      },
    },
  });

  expect(await findTotal()).toHaveTextContent("Total 7 hari");
  expect(outletSelect()).toBeEnabled();
});
