import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { Invoice } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { invoice, openInvoice, subscriptions } from "../../testing/billing.ts";
import { hold } from "../../testing/hold.ts";
import { openBilling } from "../../testing/open-billing.ts";
import { textOf } from "../../testing/open-home.tsx";

const { active, grace, readOnly } = subscriptions;
const paid = invoice();

function addressOf({ id }: Invoice): string {
  return `/billing?invoiceId=${id}`;
}

function findDrawer(name: string) {
  return screen.findByRole("dialog", { name });
}

/** The label and the value of each fact, the box of the transfer included. */
function factsIn(drawer: HTMLElement): string[][] {
  return within(drawer)
    .getAllByRole("term")
    .map((term) => [textOf(term), textOf(term.nextElementSibling!)]);
}

function linesIn(drawer: HTMLElement): string[][] {
  const lines = within(drawer).getByRole("table", { name: "Rincian tagihan" });
  return within(lines)
    .getAllByRole("row")
    .map((row) => [...row.children].map(textOf));
}

function textsWithDate(part: Element): string[] {
  return [...part.querySelectorAll(":not(:has(*))")]
    .map(textOf)
    .filter((text) => /\d [A-Z][a-z]{2} \d{4}/.test(text));
}

test("shows an open invoice with all its lines and where to transfer", async () => {
  openBilling({ url: addressOf(openInvoice) });

  const drawer = await findDrawer("LUM-2026-00142");
  expect(within(drawer).getByText("Belum dibayar")).toBeInTheDocument();
  expect(
    within(drawer).getByText("Bayar sebelum 31 Des 2026"),
  ).toBeInTheDocument();
  expect(factsIn(drawer)).toEqual([
    ["Untuk", "Kopi Senja"],
    ["Periode", "1–31 Jan 2027 · bulanan"],
    ["Terbit", "17 Des 2026"],
    ["Bank", "BCA"],
    ["No. rekening", "0123 456 789"],
    ["Atas nama", "PT Lumio Kasir Indonesia"],
    ["Berita", "LUM-2026-00142"],
    ["Jumlah", "Rp 873.032"],
  ]);
  expect(linesIn(drawer)).toEqual([
    ["4 outlet × Rp 199.0001–31 Jan 2027", "Rp 796.000"],
    ["1 outlet, 12 hariOutlet baru, 20–31 Des 2026", "Rp 77.032"],
    ["PPNLumio belum memungut PPN", "Rp 0"],
    ["Total", "Rp 873.032"],
  ]);
});

test("shows a paid invoice with its payment and nothing to transfer", async () => {
  // The state of the business says nothing about an invoice that is paid.
  openBilling({
    subscription: readOnly,
    url: addressOf(paid),
    invoices: [
      openInvoice,
      { ...paid, billingInterval: "yearly", buyerTaxId: "0123456789012345" },
    ],
  });

  const drawer = await findDrawer("LUM-2026-00118");
  expect(within(drawer).getByText("Lunas")).toBeInTheDocument();
  expect(within(drawer).getByText("Dibayar 28 Nov 2026")).toBeInTheDocument();
  expect(factsIn(drawer)).toEqual([
    ["Untuk", "Kopi Senja"],
    ["NPWP", "0123456789012345"],
    ["Periode", "1–31 Des 2026 · tahunan"],
    ["Terbit", "17 Nov 2026"],
    ["Referensi", "BCA 2811 0442"],
  ]);
  expect(drawer).not.toHaveTextContent(/bayar sebelum|jatuh tempo|transfer/i);
});

test("leaves out a reference that nobody wrote down", async () => {
  openBilling({
    url: addressOf(paid),
    invoices: [{ ...paid, paymentReference: null }],
  });

  const drawer = await findDrawer("LUM-2026-00118");
  expect(factsIn(drawer).map(([label]) => label)).toEqual([
    "Untuk",
    "Periode",
    "Terbit",
  ]);
});

test.each([
  { state: "the days of grace", subscription: grace },
  { state: "blocked sales", subscription: readOnly },
])("says in $state that the open invoice is late", async ({ subscription }) => {
  openBilling({ subscription, url: addressOf(openInvoice) });

  const drawer = await findDrawer("LUM-2026-00142");
  expect(
    within(drawer).getByText("Lewat jatuh tempo 31 Des 2026"),
  ).toBeInTheDocument();
  expect(drawer).not.toHaveTextContent("Bayar sebelum");
});

// Midnight of the first and the last day where the outlet is.
test.each([
  { zone: "WIB", from: "2026-12-19T17:00:00Z", to: "2026-12-31T17:00:00Z" },
  { zone: "WITA", from: "2026-12-19T16:00:00Z", to: "2026-12-31T16:00:00Z" },
  { zone: "WIT", from: "2026-12-19T15:00:00Z", to: "2026-12-31T15:00:00Z" },
])("counts the days of a new outlet in $zone", async ({ from, to }) => {
  const [period, proRata] = openInvoice.lines;
  openBilling({
    url: addressOf(openInvoice),
    invoices: [
      {
        ...openInvoice,
        lines: [
          period,
          { ...proRata, coveredFrom: from, coveredTo: to },
          {
            ...proRata,
            // Open on the last day only.
            coveredFrom: new Date(Date.parse(to) - 86_400_000).toISOString(),
            coveredTo: to,
          },
        ],
      },
    ],
  });

  const lines = linesIn(await findDrawer("LUM-2026-00142"));
  expect(lines[1][0]).toBe("1 outlet, 12 hariOutlet baru, 20–31 Des 2026");
  expect(lines[2][0]).toBe("1 outlet, 1 hariOutlet baru, 31 Des 2026");
});

// All of these change their day at midnight in Jakarta, or in Makassar.
test.each(["America/Los_Angeles", "UTC", "Asia/Jakarta", "Pacific/Auckland"])(
  "writes the same dates for a browser in %s",
  async (timeZone) => {
    openBilling({ subscription: grace, timeZone, url: addressOf(openInvoice) });

    expect(textsWithDate(await findDrawer("LUM-2026-00142"))).toEqual([
      "Lewat jatuh tempo 31 Des 2026",
      "1–31 Jan 2027 · bulanan",
      "17 Des 2026",
      "1–31 Jan 2027",
      "Outlet baru, 20–31 Des 2026",
    ]);
    expect(textsWithDate(document.querySelector("main")!)).toEqual([
      "Masa tenggang sampai 7 Jan 2027",
      "LUM-2026-00142 · lewat jatuh tempo 31 Des 2026",
      "Bayar sebelum 7 Jan 2027",
      "Periode sebelumnya berakhir 31 Des 2026 dan tagihannya belum dibayar. Kasir masih bisa jualan sampai masa tenggang selesai.",
      "Terbit 17 Des 2026",
      "1–31 Jan 2027",
      "Terbit 17 Nov 2026",
      "1–31 Des 2026",
      "Terbit 17 Okt 2026",
      "1–30 Nov 2026",
    ]);
  },
);

test("opens from the menu of its row and closes back to the list", async () => {
  const { user, router } = openBilling();
  await user.click(
    await screen.findByRole("button", { name: "Aksi untuk LUM-2026-00118" }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Lihat tagihan" }),
  );

  const drawer = await findDrawer("LUM-2026-00118");
  expect(router.state.location.search).toEqual({ invoiceId: paid.id });

  await user.click(within(drawer).getByRole("button", { name: "Selesai" }));

  await waitFor(() => expect(drawer).not.toBeInTheDocument());
  expect(router.state.location.href).toBe("/billing");
});

test("opens from the card of the open invoice, and Back closes it", async () => {
  const { user, router } = openBilling();

  await user.click(await screen.findByRole("link", { name: "Lihat tagihan" }));

  const drawer = await findDrawer("LUM-2026-00142");
  router.history.back();
  await waitFor(() => expect(drawer).not.toBeInTheDocument());
  expect(router.state.location.href).toBe("/billing");
});

test("closes an invoice that was opened by its address", async () => {
  const { user, router } = openBilling({ url: addressOf(paid) });
  const drawer = await findDrawer("LUM-2026-00118");

  await user.click(within(drawer).getByRole("button", { name: "Tutup" }));

  await waitFor(() => expect(drawer).not.toBeInTheDocument());
  expect(router.state.location.href).toBe("/billing");
  // Back leads out of the page, not to the invoice again.
  expect(router.history.length).toBe(1);
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

test("takes an unknown invoice off the address", async () => {
  const { router } = openBilling({
    url: "/billing?invoiceId=0196a3f0-7b3c-7d2e-9c1a-5e4f6a7bffff",
  });

  await waitFor(() => expect(router.state.location.href).toBe("/billing"));
  expect(await screen.findByText("Riwayat tagihan")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("opens the invoice of the address once the list can be read", async () => {
  const { user } = openBilling({
    subscription: active,
    url: addressOf(paid),
  });
  apiServer.use(http.get("/api/invoices", () => fail(400, "E-100008")));

  const retry = await screen.findByRole("button", { name: "Coba lagi" });
  apiServer.use(http.get("/api/invoices", () => ok([paid], { total: 1 })));
  await user.click(retry);

  expect(await findDrawer("LUM-2026-00118")).toBeInTheDocument();
});

test("waits for the new list before it takes an invoice off the address", async () => {
  const { router } = openBilling({ invoices: [paid] });
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });
  router.history.push("/nowhere");
  await screen.findByRole("heading", { name: "Halaman tidak ditemukan" });
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/invoices", async () => {
      await released;
      return ok([openInvoice, paid], { total: 2 });
    }),
  );

  router.history.push(addressOf(openInvoice));
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });
  release();

  expect(await findDrawer("LUM-2026-00142")).toBeInTheDocument();
});
