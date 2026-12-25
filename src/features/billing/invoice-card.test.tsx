import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import type {
  Invoice,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  invoice,
  openInvoice,
  planPrice,
  subscriptions,
} from "../../testing/billing.ts";
import { hold } from "../../testing/hold.ts";
import { openBilling } from "../../testing/open-billing.ts";
import { textOf } from "../../testing/open-home.tsx";

const PLAN = "/api/billing/plan";
const INVOICES = "/api/invoices";

const { trial, active, grace, readOnly } = subscriptions;
const paid = invoice();

function findOpenInvoice() {
  return screen.findByRole("region", { name: "Tagihan belum dibayar" });
}

/** The amount and the sentences of a card without an invoice to pay. */
async function findCard(name: string): Promise<string[]> {
  const card = await screen.findByRole("region", { name });
  return [...card.querySelectorAll("p")].map(textOf);
}

test("shows what to transfer and where, each fact as it comes", async () => {
  openBilling();

  const card = await findOpenInvoice();
  expect(within(card).getByText("Rp 873.032")).toBeInTheDocument();
  expect(
    within(card).getByText("LUM-2026-00142 · bayar sebelum 31 Des 2026"),
  ).toBeInTheDocument();
  expect(within(card).getAllByRole("term").map(textOf)).toEqual([
    "Bank",
    "No. rekening",
    "Atas nama",
    "Berita",
  ]);
  expect(within(card).getAllByRole("definition").map(textOf)).toEqual([
    "BCA",
    "0123 456 789",
    "PT Lumio Kasir Indonesia",
    "LUM-2026-00142",
  ]);
  expect(
    within(card).getByText(
      "Tulis nomor tagihan di berita transfer. Statusnya jadi Lunas setelah tim Lumio menerima transfermu.",
    ),
  ).toBeInTheDocument();
});

test.each([
  { state: "the days of grace", subscription: grace },
  { state: "blocked sales", subscription: readOnly },
])("says in $state that the invoice is late", async ({ subscription }) => {
  openBilling({ subscription });

  expect(await findOpenInvoice()).toHaveTextContent(
    "LUM-2026-00142 · lewat jatuh tempo 31 Des 2026",
  );
});

test("copies the digits of the account number", async () => {
  const { user } = openBilling();

  await user.click(
    await screen.findByRole("button", { name: "Salin no. rekening" }),
  );

  expect(await screen.findByText("No. rekening disalin")).toBeInTheDocument();
  expect(await navigator.clipboard.readText()).toBe("0123456789");
});

test("asks to copy by hand when the browser refuses, until it copies", async () => {
  const { user } = openBilling();
  const copy = await screen.findByRole("button", {
    name: "Salin no. rekening",
  });
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
    new DOMException("Write permission denied.", "NotAllowedError"),
  );

  await user.click(copy);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Belum bisa disalin. Salin nomornya langsung dari layar.",
  );
  expect(screen.queryByText("No. rekening disalin")).not.toBeInTheDocument();

  await user.click(copy);

  expect(await screen.findByText("No. rekening disalin")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("shows an invoice that names no bank account without one", async () => {
  openBilling({ invoices: [{ ...openInvoice, transfer: null }] });

  const card = await findOpenInvoice();
  expect(card).toHaveTextContent("873.032");
  expect(within(card).queryByRole("term")).not.toBeInTheDocument();
  expect(within(card).queryByRole("button")).not.toBeInTheDocument();
  expect(card).not.toHaveTextContent("berita transfer");
});

type Case = {
  state: string;
  subscription: Subscription;
  invoices?: Invoice[];
  time?: string;
  title: string;
  texts: string[];
};

const inPeriod = "Outlet yang ditambah di tengah periode dihitung per hari.";
const inTrial =
  "Tidak ada biaya selama masa coba, termasuk untuk outlet yang ditambah sekarang.";
const none = "Tagihan dihitung dari outlet yang aktif.";
test.each<Case>([
  {
    state: "a trial",
    subscription: trial,
    title: "Tagihan pertama",
    texts: [
      "Rp 597.000",
      "Perkiraan untuk 3 outlet per bulan. Terbit 5 Jan 2027.",
      inTrial,
    ],
  },
  {
    state: "a trial that will pay by the year",
    subscription: { ...trial, billingInterval: "yearly" },
    title: "Tagihan pertama",
    texts: [
      "Rp 5.970.000",
      "Perkiraan untuk 3 outlet per tahun. Terbit 5 Jan 2027.",
      inTrial,
    ],
  },
  {
    state: "a trial whose first invoice is late",
    subscription: trial,
    time: "2027-01-05T09:00:00.000Z",
    title: "Tagihan pertama",
    texts: [
      "Rp 597.000",
      "Perkiraan untuk 3 outlet per bulan. Tagihan sedang disiapkan.",
      inTrial,
    ],
  },
  {
    state: "a trial after the first payment",
    subscription: {
      ...trial,
      currentPeriodStart: "2027-01-19T09:00:00.000Z",
      currentPeriodEnd: "2027-02-19T09:00:00.000Z",
    },
    invoices: [paid],
    title: "Tagihan berikutnya",
    texts: [
      "Rp 597.000",
      "Perkiraan untuk 3 outlet per bulan. Terbit 5 Feb 2027.",
      inPeriod,
    ],
  },
  {
    state: "a trial without an outlet",
    subscription: { ...trial, billableOutlets: 0 },
    title: "Belum ada tagihan",
    texts: [none],
  },
  {
    state: "a period before its next invoice",
    subscription: active,
    invoices: [paid],
    time: "2026-12-10T05:00:00.000Z",
    title: "Tagihan berikutnya",
    texts: [
      "Rp 796.000",
      "Perkiraan untuk 4 outlet per bulan. Terbit 18 Des 2026.",
      inPeriod,
    ],
  },
  {
    state: "a period without an active outlet",
    subscription: { ...active, billableOutlets: 0 },
    invoices: [paid],
    title: "Belum ada tagihan",
    texts: [none],
  },
  {
    state: "the days of grace without an invoice",
    subscription: grace,
    invoices: [paid],
    title: "Belum ada tagihan",
    texts: ["Tagihan sedang disiapkan."],
  },
  {
    // Its first outlet is there, and the job that makes the invoices runs once
    // an hour.
    state: "blocked sales without an invoice",
    subscription: readOnly,
    title: "Belum ada tagihan",
    texts: ["Tagihan sedang disiapkan."],
  },
  {
    state: "blocked sales without an active outlet",
    subscription: { ...readOnly, billableOutlets: 0 },
    title: "Belum ada tagihan",
    texts: [none],
  },
])(
  "asks for no payment in $state",
  async ({ subscription, invoices = [], time, title, texts }) => {
    openBilling({ subscription, invoices, time });

    expect(await findCard(title)).toEqual(texts);
    expect(
      screen.queryByText(/tagihan(nya)? belum dibayar/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Transfer ke")).not.toBeInTheDocument();
  },
);

test("estimates no amount without a price", async () => {
  openBilling({ subscription: trial, invoices: [] });
  apiServer.use(http.get(PLAN, () => fail(400, "E-100008")));

  expect(await findCard("Tagihan pertama")).toEqual([
    "Terbit 5 Jan 2027.",
    inTrial,
  ]);
});

test("shows the invoice while the price is still to come", async () => {
  const { released, release } = hold();
  openBilling();
  apiServer.use(
    http.get(PLAN, async () => {
      await released;
      return ok(planPrice);
    }),
  );

  expect(await findOpenInvoice()).toHaveTextContent("873.032");
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();

  release();

  expect(await screen.findByRole("radiogroup")).toBeInTheDocument();
});

test("offers one retry when the invoices cannot be read", async () => {
  const { user } = openBilling();
  apiServer.use(http.get(INVOICES, () => fail(400, "E-100008")));

  const retry = await screen.findByRole("button", { name: "Coba lagi" });
  expect(retry).toHaveAccessibleDescription("Tagihan belum bisa dibuka");
  expect(screen.queryByText(/^Rp.873/)).not.toBeInTheDocument();

  apiServer.use(
    http.get(INVOICES, () => ok([openInvoice, paid], { total: 2 })),
  );
  await user.click(retry);

  expect(await findOpenInvoice()).toHaveTextContent("873.032");
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});
