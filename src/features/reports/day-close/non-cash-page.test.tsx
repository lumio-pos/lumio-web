import { act, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import {
  dayClose,
  nonCashPayments,
  tenderTotal,
} from "../../../testing/day-close.ts";
import { hold } from "../../../testing/hold.ts";
import { openDayClose } from "../../../testing/open-day-close.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { bintaro, kemang } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";

const day = `/reports/day-close/${bintaro.id}/2026-12-19`;
const url = `${day}/non-cash`;
const payments = `/api/outlets/${bintaro.id}/day-close-reports/2026-12-19/non-cash-payments`;

const table = () => screen.getByRole("table", { name: "Pembayaran non-tunai" });
const searchField = () =>
  screen.getByRole("searchbox", { name: "Cari no. referensi" });
const checkbox = () =>
  screen.getByRole("checkbox", { name: "Hanya tanpa no. referensi" });

/** The texts of the rows, once the payments are there. */
async function findRows() {
  await within(await screen.findByRole("table")).findAllByRole("rowheader");
  return within(table())
    .getAllByRole("rowheader")
    .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
}
const receiptsIn = (rows: string[][]) => rows.map(([, receipt]) => receipt);

/** The last request for payments, without what never changes. */
function lastFilters(asked: string[]) {
  const address = asked.findLast((each) => each.startsWith(payments));
  const search = Object.fromEntries(
    new URL(address!, "http://localhost").searchParams,
  );
  const { sort, page, pageSize, ...filters } = search;
  expect({ sort, page, pageSize }).toEqual({
    sort: "-paidAt",
    page: "1",
    pageSize: "50",
  });
  return filters;
}

test("shows every payment of the day without cash, the latest first", async () => {
  const { asked } = openDayClose(url);

  expect(await findRows()).toEqual([
    [
      "21.32",
      "BTR-B-000486",
      "QRIS di mesin EDC",
      "204918",
      "Pembayaran",
      "Rp 44.000",
    ],
    [
      "21.05",
      "BTR-B-000481",
      "Kartu di mesin EDC",
      "771203",
      "Pembayaran",
      "Rp 68.000",
    ],
    [
      "20.47",
      "BTR-B-000477",
      "QRIS statis",
      "Tidak diisi",
      "Pembayaran",
      "Rp 26.000",
    ],
    [
      "19.58",
      "BTR-B-000470",
      "Kartu di mesin EDC",
      "771188",
      "Refund",
      "-Rp 28.000",
    ],
    [
      "18.12",
      "BTR-B-000455",
      "Transfer bank",
      "BCA 1912-883",
      "Pembayaran",
      "Rp 96.000",
    ],
    [
      "17.40",
      "BTR-B-000449",
      "QRIS di mesin EDC",
      "204771",
      "Pembayaran",
      "Rp 22.000",
    ],
    [
      "16.21",
      "BTR-B-000438",
      "QRIS statis",
      "551902",
      "Pembayaran",
      "Rp 30.000",
    ],
  ]);
  expect(
    screen.getByText(
      "Kopi Senja · Bintaro · Sab, 19 Des 2026. Cocokkan dengan mutasi bank atau slip EDC.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("7 baris")).toBeInTheDocument();
  expect(
    screen.getByText("Menampilkan 1–7 dari 7 · tunai tidak ditampilkan"),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Sab, 19 Des 2026" }),
  ).toHaveAttribute("href", day);
  expect(document.title).toBe("Pembayaran non-tunai · Lumio");
  expect(lastFilters(asked)).toEqual({});
});

test("finds a payment by its reference number", async () => {
  const { user, router, asked } = openDayClose(url);
  await findRows();

  await user.type(searchField(), " BCA 1912-883 ");

  await waitFor(async () =>
    expect(receiptsIn(await findRows())).toEqual(["BTR-B-000455"]),
  );
  expect(lastFilters(asked)).toEqual({ referenceNumber: "BCA 1912-883" });
  expect(router.state.location.search).toEqual({ search: "BCA 1912-883" });
  expect(screen.getByText("1 baris")).toBeInTheDocument();
});

test("a number of digits in the address is searched for as a text", async () => {
  const { asked } = openDayClose(`${url}?search=204918`);

  expect(receiptsIn(await findRows())).toEqual(["BTR-B-000486"]);

  expect(searchField()).toHaveValue("204918");
  expect(lastFilters(asked)).toEqual({ referenceNumber: "204918" });
});

test("a search and the payments without a number take each other off", async () => {
  const { user, router, asked } = openDayClose(`${url}?search=204918`);
  await findRows();

  await user.click(checkbox());

  await waitFor(async () =>
    expect(receiptsIn(await findRows())).toEqual(["BTR-B-000477"]),
  );
  expect(checkbox()).toBeChecked();
  expect(searchField()).toHaveValue("");
  expect(router.state.location.search).toEqual({ noReference: true });
  expect(lastFilters(asked)).toEqual({ hasReference: "false" });

  await user.type(searchField(), "771203");

  await waitFor(async () =>
    expect(receiptsIn(await findRows())).toEqual(["BTR-B-000481"]),
  );
  expect(checkbox()).not.toBeChecked();
  expect(router.state.location.search).toEqual({ search: "771203" });
});

test("a tick right after a typed number stays", async () => {
  const { user, router } = openDayClose(url);
  await findRows();

  await user.type(searchField(), "204918");
  await user.click(checkbox());
  // The field sends what was typed after a pause of 300.
  await new Promise((resolve) => setTimeout(resolve, 400));

  expect(checkbox()).toBeChecked();
  expect(searchField()).toHaveValue("");
  expect(router.state.location.search).toEqual({ noReference: true });
});

test("offers the tenders of the day, without cash", async () => {
  const { user, router, asked } = openDayClose(url);
  await findRows();

  await user.click(screen.getByRole("button", { name: /Metode$/ }));
  expect((await screen.findAllByRole("option")).map(textOf)).toEqual([
    "Semua metode",
    "QRIS di mesin EDC",
    "Kartu di mesin EDC",
    "QRIS statis",
    "Transfer bank",
  ]);
  await user.click(screen.getByRole("option", { name: "QRIS statis" }));

  await waitFor(async () =>
    expect(receiptsIn(await findRows())).toEqual([
      "BTR-B-000477",
      "BTR-B-000438",
    ]),
  );
  const { tenderId } = tenderTotal("static_qris", 0, 0);
  expect(router.state.location.search).toEqual({ tenderId });
  expect(lastFilters(asked)).toEqual({ tenderId });
});

test("a number that no payment has leads back to all of them", async () => {
  const { user, router } = openDayClose(`${url}?search=2049`);

  expect(
    await screen.findByRole("heading", { name: "Pembayaran tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(screen.getByText("0 baris")).toBeInTheDocument();
  const { released, release } = hold();
  apiServer.use(
    http.get(payments, async () => {
      await released;
      return undefined;
    }),
  );
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  // That none was found says nothing about the whole day.
  await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
  expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  release();
  expect(await findRows()).toHaveLength(7);
  expect(router.state.location.search).toEqual({});
  expect(searchField()).toHaveValue("");
  expect(
    screen.getByRole("heading", { name: "Pembayaran non-tunai", level: 1 }),
  ).toHaveFocus();
});

test("a day that took only cash says so", async () => {
  openDayClose(url, {
    day: dayClose({ tenderTotals: [tenderTotal("cash", 3, 90_000)] }),
  });
  apiServer.use(http.get(payments, () => ok([], { total: 0 })));

  expect(
    await screen.findByRole("heading", {
      name: "Belum ada pembayaran non-tunai",
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Hapus filter" }),
  ).not.toBeInTheDocument();
});

test("goes through the pages, and a filter starts at the first one", async () => {
  const { user, router, asked } = openDayClose(url);
  apiServer.use(
    http.get(payments, ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get("page"));
      const rows = nonCashPayments.map((payment) => ({
        ...payment,
        paymentId: `${payment.paymentId} ${page}`,
        receiptNumber: `${payment.receiptNumber} ${page}`,
      }));
      return ok(rows, { total: 120 });
    }),
  );
  await findRows();
  expect(
    screen.getByText("Menampilkan 1–50 dari 120 · tunai tidak ditampilkan"),
  ).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));

  await waitFor(async () =>
    expect(receiptsIn(await findRows())[0]).toBe("BTR-B-000486 2"),
  );
  expect(router.state.location.search).toEqual({ page: 2 });
  await user.click(checkbox());
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ noReference: true }),
  );
  await waitFor(() => expect(asked.at(-1)).toContain("page=1"));
});

test("a time that is not on the business date says its own date", async () => {
  openDayClose(url, { timeZone: "Asia/Makassar" });
  const [first, second] = nonCashPayments;
  apiServer.use(
    http.get(payments, () =>
      ok(
        [
          { ...first, paidAt: "2026-12-19T18:05:00.000Z" },
          { ...second, paidAt: "2026-12-19T14:05:00.000Z" },
        ],
        { total: 2 },
      ),
    ),
  );

  const rows = await findRows();

  // The person is in another zone than the outlet.
  expect(rows.map(([time]) => time)).toEqual(["01.05 WIB20 Des", "21.05 WIB"]);
});

test("payments that do not come leave the filters, and can be asked for again", async () => {
  let isBroken = true;
  const { user } = openDayClose(url);
  apiServer.use(
    http.get(payments, () => (isBroken ? fail(400, "E-100005") : undefined)),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Pembayaran non-tunai belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(searchField()).toBeInTheDocument();
  expect(screen.queryByText(/baris/)).not.toBeInTheDocument();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(7);
  expect(
    screen.getByRole("heading", { name: "Pembayaran non-tunai", level: 1 }),
  ).toHaveFocus();
});

test("other filters show no payment as theirs before the answer is there", async () => {
  const { user } = openDayClose(url);
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.get(payments, async () => {
      await released;
      return undefined;
    }),
  );

  await user.click(checkbox());

  await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
  release();
  await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "false"));
  expect(receiptsIn(await findRows())).toEqual(["BTR-B-000477"]);
});

test("another day shows no payment of the one before", async () => {
  const { router } = openDayClose(url);
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.get(payments.replace("12-19", "12-18"), async () => {
      await released;
      return ok([], { total: 0 });
    }),
  );

  // As the Back button of the browser does when it skips the pages between.
  act(() => router.history.push(url.replace("12-19", "12-18")));

  expect(await screen.findByText(/Jum, 18 Des 2026\. /)).toBeInTheDocument();
  // The day is there, and its payments are not.
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Metode$/ })).toBeEnabled(),
  );
  expect(table()).toHaveAttribute("aria-busy", "true");
  expect(within(table()).queryByRole("rowheader")).not.toBeInTheDocument();
  release();
  expect(
    await screen.findByRole("heading", {
      name: "Belum ada pembayaran non-tunai",
    }),
  ).toBeInTheDocument();
});

test("a day that has not begun is not found", async () => {
  openDayClose(url);
  apiServer.use(http.get(/day-close-reports/, () => fail(400, "E-100008")));

  expect(
    await screen.findByRole("heading", {
      name: "Hari bisnis ini tidak ditemukan",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tutup hari" })).toHaveAttribute(
    "href",
    `/reports/day-close?outletId=${bintaro.id}`,
  );
});

test.each([
  {
    who: "a person of other outlets",
    answers: { outlets: [kemang] },
    title: "Kamu tidak punya akses ke outlet ini",
  },
  {
    who: "a role without the days",
    answers: { user: { permissions: without("day-close-reports.view") } },
    title: "Kamu tidak punya akses ke Laporan",
  },
])("$who sees no payment, and nothing is asked", async ({ answers, title }) => {
  const { asked, untilIdle } = openDayClose(url, answers);

  expect(
    await screen.findByRole("heading", { name: title }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((each) => each.includes("day-close"))).toEqual([]);
});
