import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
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
import { without } from "../../testing/permissions.ts";

const SUBSCRIPTION = "/api/subscription";
const PLAN = "/api/billing/plan";
const INVOICES = "/api/invoices";

const { trial, active, grace, readOnly, suspended } = subscriptions;
const paid = invoice();

/** The badge, the headline and the text of the card with the state. */
async function findStatus(): Promise<string[]> {
  const intervals = await screen.findByRole("radiogroup", {
    name: "Cara bayar",
  });
  const head = intervals.closest("section")!.firstElementChild!;
  return [...head.children].map(textOf);
}

/** The two texts of the banner above the cards. */
function bannerTexts(title: string): string[] {
  const { parentElement } = screen.getByText(title, { selector: "p" });
  return [...parentElement!.children].map(textOf);
}

test("shows a running period with what an outlet costs", async () => {
  openBilling();

  expect(await findStatus()).toEqual([
    "Aktif",
    "Periode berjalan sampai 31 Des 2026",
    "Bayar bulanan untuk 4 outlet aktif. Tagihan berikutnya sudah terbit.",
  ]);
  const monthly = screen.getByRole("radio", { name: "Bulanan" });
  expect(monthly).toBeChecked();
  expect(monthly).toHaveAccessibleDescription(
    /^Rp\s199\.000 per outlet per bulan$/,
  );
  const yearly = screen.getByRole("radio", { name: "Tahunan" });
  expect(yearly).not.toBeChecked();
  expect(yearly).toHaveAccessibleDescription(
    /^Rp\s1\.990\.000 per outlet per tahun Hemat 2 bulan$/,
  );
  expect(document.title).toBe("Langganan · Lumio");
});

type Case = {
  state: string;
  subscription: Subscription;
  invoices?: Invoice[];
  time?: string;
  texts: string[];
};

const payInTrial =
  "Bayar sebelum masa coba selesai supaya kasir tetap bisa jualan.";
test.each<Case>([
  {
    state: "before its first invoice",
    subscription: trial,
    texts: [
      "Masa coba",
      "Masa coba sampai 19 Jan 2027",
      `Semua fitur terbuka. Tagihan pertama terbit 5 Jan 2027. ${payInTrial}`,
    ],
  },
  {
    state: "on the day of its first invoice, which is not there yet",
    subscription: trial,
    time: "2027-01-05T09:00:00.000Z",
    texts: [
      "Masa coba",
      "Masa coba sampai 19 Jan 2027",
      `Semua fitur terbuka. Tagihan sedang disiapkan. ${payInTrial}`,
    ],
  },
  {
    state: "with its first invoice",
    subscription: trial,
    invoices: [openInvoice],
    texts: [
      "Masa coba",
      "Masa coba sampai 19 Jan 2027",
      `Semua fitur terbuka. Tagihan pertama sudah terbit. ${payInTrial}`,
    ],
  },
  {
    state: "after the first payment",
    subscription: {
      ...trial,
      currentPeriodStart: "2027-01-19T09:00:00.000Z",
      currentPeriodEnd: "2027-02-19T09:00:00.000Z",
    },
    invoices: [paid],
    texts: [
      "Masa coba",
      "Masa coba sampai 19 Jan 2027",
      "Semua fitur terbuka. Tagihan pertama sudah lunas, jadi kasir tetap bisa jualan setelah masa coba.",
    ],
  },
  {
    state: "without an outlet",
    subscription: { ...trial, billableOutlets: 0 },
    texts: [
      "Masa coba",
      "Masa coba sampai 19 Jan 2027",
      "Semua fitur terbuka.",
    ],
  },
])("a trial $state", async ({ subscription, invoices = [], time, texts }) => {
  openBilling({ subscription, invoices, time });

  expect(await findStatus()).toEqual(texts);
});

test.each<Case>([
  {
    state: "before the next invoice",
    subscription: active,
    invoices: [paid],
    time: "2026-12-17T16:59:59.999Z",
    texts: [
      "Aktif",
      "Periode berjalan sampai 31 Des 2026",
      "Bayar bulanan untuk 4 outlet aktif. Tagihan berikutnya terbit 18 Des 2026.",
    ],
  },
  {
    state: "at the time of the next invoice, which is not there yet",
    subscription: active,
    invoices: [paid],
    time: "2026-12-17T17:00:00.000Z",
    texts: [
      "Aktif",
      "Periode berjalan sampai 31 Des 2026",
      "Bayar bulanan untuk 4 outlet aktif. Tagihan sedang disiapkan.",
    ],
  },
  {
    state: "that is paid by the year",
    subscription: { ...active, billingInterval: "yearly" },
    texts: [
      "Aktif",
      "Periode berjalan sampai 31 Des 2026",
      "Bayar tahunan untuk 4 outlet aktif. Tagihan berikutnya sudah terbit.",
    ],
  },
  {
    state: "without an active outlet",
    subscription: { ...active, billableOutlets: 0 },
    invoices: [paid],
    texts: [
      "Aktif",
      "Periode berjalan sampai 31 Des 2026",
      "Tidak ada outlet yang aktif.",
    ],
  },
])("a period $state", async ({ subscription, invoices, time, texts }) => {
  openBilling({ subscription, invoices, time });

  expect(await findStatus()).toEqual(texts);
});

test.each<Case & { banner: string[] }>([
  {
    state: "the days of grace",
    subscription: grace,
    texts: [
      "Masa tenggang",
      "Bayar sebelum 7 Jan 2027",
      "Periode sebelumnya berakhir 31 Des 2026 dan tagihannya belum dibayar. Kasir masih bisa jualan sampai masa tenggang selesai.",
    ],
    banner: [
      "Masa tenggang sampai 7 Jan 2027",
      "Bayar tagihan supaya kasir tetap bisa jualan setelah tanggal itu.",
    ],
  },
  {
    state: "the days of grace after a trial",
    subscription: {
      ...grace,
      trialEndsAt: "2026-12-31T09:00:00.000Z",
      currentPeriodStart: null,
      currentPeriodEnd: null,
    },
    texts: [
      "Masa tenggang",
      "Bayar sebelum 7 Jan 2027",
      "Masa coba berakhir 31 Des 2026 dan tagihannya belum dibayar. Kasir masih bisa jualan sampai masa tenggang selesai.",
    ],
    banner: [
      "Masa tenggang sampai 7 Jan 2027",
      "Bayar tagihan supaya kasir tetap bisa jualan setelah tanggal itu.",
    ],
  },
  {
    state: "the days of grace without an invoice",
    subscription: { ...grace, billableOutlets: 0 },
    invoices: [paid],
    texts: [
      "Masa tenggang",
      "Masa tenggang sampai 7 Jan 2027",
      "Periode sebelumnya berakhir 31 Des 2026. Kasir masih bisa jualan sampai masa tenggang selesai.",
    ],
    banner: [
      "Masa tenggang sampai 7 Jan 2027",
      "Kasir masih bisa jualan sampai tanggal itu.",
    ],
  },
  {
    state: "blocked sales",
    subscription: readOnly,
    texts: [
      "Tidak aktif",
      "Jualan diblokir sejak 8 Jan 2027",
      "Laporan dan ekspor tetap bisa dibuka. Data usahamu disimpan sampai 7 Jan 2028. Setelah dibayar, periode baru mulai dari tanggal bayar.",
    ],
    banner: [
      "Jualan diblokir",
      "Kasir tidak bisa jualan sampai tagihan dibayar. Laporan tetap bisa dibuka.",
    ],
  },
  {
    state: "blocked sales without an invoice",
    subscription: { ...readOnly, billableOutlets: 0 },
    invoices: [paid],
    texts: [
      "Tidak aktif",
      "Jualan diblokir sejak 8 Jan 2027",
      "Laporan dan ekspor tetap bisa dibuka. Data usahamu disimpan sampai 7 Jan 2028.",
    ],
    banner: ["Jualan diblokir", "Laporan tetap bisa dibuka."],
  },
  {
    state: "a suspension with an open invoice",
    subscription: suspended,
    texts: [
      "Tidak aktif",
      "Dihentikan oleh Lumio sejak 18 Des 2026",
      "Hubungi Lumio untuk membuka jualan lagi. Membayar tagihan saja tidak membuka jualan lagi. Laporan dan ekspor tetap bisa dibuka.",
    ],
    banner: [
      "Jualan dihentikan oleh Lumio",
      "Hubungi Lumio untuk membuka jualan lagi. Membayar tagihan saja tidak membuka jualan lagi. Laporan dan ekspor tetap bisa dibuka.",
    ],
  },
  {
    state: "a suspension without an open invoice",
    subscription: suspended,
    invoices: [paid],
    texts: [
      "Tidak aktif",
      "Dihentikan oleh Lumio sejak 18 Des 2026",
      "Hubungi Lumio untuk membuka jualan lagi. Laporan dan ekspor tetap bisa dibuka.",
    ],
    banner: [
      "Jualan dihentikan oleh Lumio",
      "Hubungi Lumio untuk membuka jualan lagi. Laporan dan ekspor tetap bisa dibuka.",
    ],
  },
])(
  "$state, with a banner above the cards",
  async ({ subscription, invoices, texts, banner }) => {
    openBilling({ subscription, invoices });

    expect(await findStatus()).toEqual(texts);
    expect(bannerTexts(banner[0])).toEqual(banner);
  },
);

test.each([
  // Midnight in Jakarta, when the period ends that is paid.
  ["2026-12-31T16:59:59.000Z", "LUM-2026-00142 · bayar sebelum 31 Des 2026"],
  [
    "2026-12-31T17:00:00.000Z",
    "LUM-2026-00142 · lewat jatuh tempo 31 Des 2026",
  ],
])(
  "the invoice of a suspended business is late from its own day on: %s",
  async (time, text) => {
    openBilling({ subscription: suspended, time });

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Salin no. rekening" }),
    ).toBeEnabled();
  },
);

test("says when the next invoice of a suspended business comes", async () => {
  openBilling({
    subscription: {
      ...suspended,
      currentPeriodEnd: "2027-01-31T17:00:00.000Z",
    },
    invoices: [paid],
  });

  const card = await screen.findByRole("region", {
    name: "Tagihan berikutnya",
  });
  expect(card).toHaveTextContent("Terbit 18 Jan 2027.");
});

test.each([
  ["2027-01-19T09:00:00.000Z", true],
  ["2026-12-19T09:00:00.000Z", false],
])(
  "a business suspended before its first payment adds outlets for free until its trial ends on %s: %s",
  async (trialEndsAt, isFree) => {
    openBilling({
      subscription: { ...trial, status: suspended.status, trialEndsAt },
      invoices: [],
    });

    const card = await screen.findByRole("region", { name: "Tagihan pertama" });
    expect(card.textContent.includes("selama masa coba")).toBe(isFree);
  },
);

test("reads the session again when a suspension came or went since", async () => {
  const { asked, untilIdle } = openBilling({
    subscription: suspended,
    user: { subscriptionStatus: readOnly.status },
  });
  await findStatus();
  await untilIdle();

  expect(
    asked.filter((each) => each.includes("get-session")).length,
  ).toBeGreaterThan(1);
});

// Every sample changes its day at midnight in Jakarta.
test.each(["America/Los_Angeles", "UTC", "Asia/Jayapura"])(
  "writes the days of Jakarta for a browser in %s",
  async (timeZone) => {
    openBilling({ subscription: grace, timeZone });

    expect(await findStatus()).toEqual([
      "Masa tenggang",
      "Bayar sebelum 7 Jan 2027",
      expect.stringMatching(/^Periode sebelumnya berakhir 31 Des 2026 dan /),
    ]);
  },
);

test("says that it loads until the last part is there", async () => {
  const { released, release } = hold();
  openBilling();
  apiServer.use(
    http.get(PLAN, async () => {
      await released;
      return ok(planPrice);
    }),
  );

  const title = await screen.findByRole("heading", { level: 1 });
  expect(title).toHaveTextContent("Langganan");
  expect(screen.getByText("Memuat")).toBeInTheDocument();
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();

  release();

  expect(await findStatus()).toContain("Aktif");
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test("stands in for the page when the subscription cannot be read, until it can", async () => {
  const { user } = openBilling({ subscription: grace });
  apiServer.use(http.get(SUBSCRIPTION, () => fail(400, "E-100008")));

  const card = await screen.findByRole("alert");
  expect(
    within(card).getByRole("heading", { name: "Langganan belum bisa dibuka" }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/tagihan/i)).not.toBeInTheDocument();

  apiServer.use(http.get(SUBSCRIPTION, () => ok(grace)));
  await user.click(within(card).getByRole("button", { name: "Coba lagi" }));

  expect(await findStatus()).toContain("Bayar sebelum 7 Jan 2027");
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

test.each([
  {
    state: "a trial",
    subscription: trial,
    texts: [
      "Masa coba",
      "Masa coba sampai 19 Jan 2027",
      `Semua fitur terbuka. ${payInTrial}`,
    ],
  },
  {
    state: "a running period",
    subscription: active,
    texts: [
      "Aktif",
      "Periode berjalan sampai 31 Des 2026",
      "Bayar bulanan untuk 4 outlet aktif.",
    ],
  },
  {
    state: "the days of grace",
    subscription: grace,
    texts: [
      "Masa tenggang",
      "Masa tenggang sampai 7 Jan 2027",
      "Periode sebelumnya berakhir 31 Des 2026. Kasir masih bisa jualan sampai masa tenggang selesai.",
    ],
  },
])(
  "says nothing about an invoice of $state while the list cannot be read",
  async ({ subscription, texts }) => {
    openBilling({ subscription });
    apiServer.use(http.get(INVOICES, () => fail(400, "E-100008")));

    expect(await findStatus()).toEqual(texts);
  },
);

test("shows the ways to pay without a price while the plan cannot be read", async () => {
  const { user } = openBilling();
  apiServer.use(http.get(PLAN, () => fail(400, "E-100008")));

  expect(await findStatus()).toContain("Aktif");
  const yearly = screen.getByRole("radio", { name: "Tahunan" });
  expect(yearly).toHaveAccessibleDescription("per outlet per tahun");
  const retry = screen.getByRole("button", { name: "Coba lagi" });
  expect(retry).toHaveAccessibleDescription("Harga belum bisa dimuat.");

  apiServer.use(http.get(PLAN, () => ok(planPrice)));
  await user.click(retry);

  await waitFor(() =>
    expect(yearly).toHaveAccessibleDescription(/1\.990\.000/),
  );
  expect(retry).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

test.each([
  { yearlyPerOutlet: 1_990_000, badge: "Hemat 2 bulan" },
  { yearlyPerOutlet: 1_990_001, badge: "Hemat 1 bulan" },
  { yearlyPerOutlet: 2_189_001, badge: "" },
  { yearlyPerOutlet: 2_500_000, badge: "" },
])(
  "a year of $yearlyPerOutlet saves as many whole months: $badge",
  async ({ yearlyPerOutlet, badge }) => {
    openBilling();
    apiServer.use(http.get(PLAN, () => ok({ ...planPrice, yearlyPerOutlet })));

    await findStatus();
    const yearly = screen.getByRole("radio", { name: "Tahunan" });
    expect(textOf(yearly.closest("label")!)).toMatch(
      new RegExp(`^Tahunan${badge}Rp`),
    );
  },
);

test("asks for nothing and has no line in the sidebar without the right to see bills", async () => {
  const { asked } = openBilling({
    user: { permissions: without("billing.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Langganan",
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Langganan" }),
  ).not.toBeInTheDocument();
  expect(
    asked.filter((address) => /subscription|billing|invoices/.test(address)),
  ).toEqual([]);
});
