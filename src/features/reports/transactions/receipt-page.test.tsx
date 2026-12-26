import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import type { Refund } from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { openReceipt } from "../../../testing/open-receipt.ts";
import { bintaro, denpasar, kemang } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { session } from "../../../testing/session.ts";
import {
  cash,
  coffee,
  croissant,
  modifier,
  refund,
  sale,
  saleLine,
  till,
  transfer,
} from "../../../testing/transactions.ts";

const refundedCroissant = refund([
  {
    saleLineId: croissant.id,
    itemName: croissant.itemName,
    quantity: 1,
    amount: 28_000,
    stockAction: "waste",
    costAmount: null,
  },
]);
/** As the design draws it. */
const drawn = {
  sale: sale({
    status: "partially_refunded",
    lines: [
      coffee,
      { ...croissant, refundedQuantity: 1, refundedAmount: 28_000 },
    ],
    refunds: [refundedCroissant],
  }),
  refunds: [refundedCroissant],
};

const findTitle = (name = "Struk BTR-B-000470") =>
  screen.findByRole("heading", { name, level: 1 });
/** The frame of the table in it has the same name. */
const cardOf = (name: string) =>
  within(screen.getAllByRole("region", { name })[0]);

const rowsOf = (name: string) =>
  cardOf(name)
    .getAllByRole("rowheader")
    .map((cell) => [...(cell.parentElement?.children ?? [])].map(textOf));
const amountsOf = (name: string) =>
  cardOf(name)
    .getAllByRole("term")
    .map((term) => [...(term.parentElement?.children ?? [])].map(textOf));

test("shows what was sold, how it was paid and what was paid back", async () => {
  openReceipt(drawn);

  await findTitle();
  expect(
    await screen.findByText(
      "Sab, 19 Des 2026, 19.42 · Kopi Senja · Bintaro · Kasir B · Sari Lestari · Pesanan 38",
    ),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(rowsOf("Refund")).toEqual([
      [
        "19 Des, 19.58",
        "Croissant Cokelat Almond dengan Taburan Gula Halus × 1Dibuang, stok tidak kembali",
        "Kartu di mesin EDCRef. 771188",
        "Kualitas buruk",
        "Rina WijayaBack office",
        "-Rp 28.000",
      ],
    ]),
  );
  expect(rowsOf("Item")).toEqual([
    [
      "Es Kopi Susu Gula ArenLarge +Rp 5.000 · Kurang manis",
      "2",
      "Rp 27.000",
      "Rp 54.000",
      "—",
    ],
    [
      "Croissant Cokelat Almond dengan Taburan Gula Halus",
      "1",
      "Rp 28.000",
      "Rp 28.000",
      "1 · Rp 28.000",
    ],
  ]);
  expect(amountsOf("Item")).toEqual([
    ["Subtotal", "Rp 82.000"],
    ["Diskon", "Rp 0"],
    ["PBJT 10% (termasuk di harga)", "Rp 7.455"],
    ["Total", "Rp 82.000"],
  ]);
  expect(cardOf("Item").getByText("Refund sebagian")).toBeInTheDocument();
  expect(amountsOf("Pembayaran")).toEqual([
    ["Kartu di mesin EDC", "Rp 82.000"],
    ["No. referensi", "771140"],
    ["Kembalian", "Rp 0"],
    ["Sudah direfund", "Rp 28.000"],
    ["Bisa direfund", "Rp 54.000"],
  ]);
  expect(
    screen.getByText("Hari bisnis 19 Des 2026 · masuk ke server 19 Des 21.40"),
  ).toBeInTheDocument();
  expect(document.title).toBe("Struk BTR-B-000470 · Lumio");
});

test("a sale without a refund has no card for them", async () => {
  openReceipt();

  await findTitle();

  expect(
    screen.queryByRole("region", { name: "Refund" }),
  ).not.toBeInTheDocument();
  expect(cardOf("Item").getByText("Lunas")).toBeInTheDocument();
  expect(amountsOf("Pembayaran").slice(-2)).toEqual([
    ["Sudah direfund", "Rp 0"],
    ["Bisa direfund", "Rp 82.000"],
  ]);
});

test("a tax on top of the price, a discount and two payments", async () => {
  const line = saleLine(1, "Nasi Goreng Kampung", 1, 32_000, {
    modifiers: [
      {
        modifierId: "egg",
        modifierGroupId: "extra",
        name: "Tanpa telur",
        priceDelta: -2_000,
        ingredientDeltas: [],
      },
    ],
    lineAmount: 30_000,
    netAmount: 20_000,
    totalAmount: 21_500,
    taxRatePercent: "7.5",
  });
  openReceipt({
    sale: sale({
      lines: [line],
      isTaxInclusive: false,
      taxes: [
        {
          taxType: "pbjt",
          ratePercent: "7.5",
          baseAmount: 20_000,
          amount: 1_500,
        },
      ],
      tenders: [
        { ...cash, id: "1", amount: 11_500, tenderedAmount: 20_000 },
        { ...transfer, id: "2", amount: 10_000, referenceNumber: null },
      ],
      changeAmount: 8_500,
    }),
  });

  await findTitle();

  expect(rowsOf("Item")).toEqual([
    [
      "Nasi Goreng KampungTanpa telur -Rp 2.000",
      "1",
      "Rp 30.000",
      "Rp 30.000",
      "—",
    ],
  ]);
  expect(amountsOf("Item")).toEqual([
    ["Subtotal", "Rp 30.000"],
    ["Diskon", "-Rp 10.000"],
    ["PBJT 7,5%", "Rp 1.500"],
    ["Total", "Rp 21.500"],
  ]);
  expect(amountsOf("Pembayaran").slice(0, 3)).toEqual([
    ["Tunai", "Rp 11.500"],
    ["Transfer bank", "Rp 10.000"],
    ["Kembalian", "Rp 8.500"],
  ]);
});

test("options that take off more than the price make it 0", async () => {
  const line = saleLine(1, "Es Teh", 12, 0, {
    listUnitPrice: 5_000,
    modifiers: [modifier("Gelas sendiri", -22_872)],
  });
  openReceipt({ sale: sale({ lines: [line] }) });

  await findTitle();

  expect(rowsOf("Item")).toEqual([
    ["Es TehGelas sendiri -Rp 22.872", "12", "Rp 0", "Rp 0", "—"],
  ]);
});

test("without a tax there is no line for it", async () => {
  openReceipt({ sale: sale({ taxes: [] }) });

  await findTitle();

  expect(amountsOf("Item").map(([label]) => label)).toEqual([
    "Subtotal",
    "Diskon",
    "Total",
  ]);
});

test("a sale that is odd says why, beside its status", async () => {
  openReceipt({
    sale: sale({ flags: ["totals_mismatch", "clock_out_of_range"] }),
  });

  await findTitle();

  expect(screen.getByText("Perlu dicek")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Alasannya: total tidak cocok dan jam tablet tidak cocok.",
    ),
  ).toBeInTheDocument();
  expect(cardOf("Item").getByText("Lunas")).toBeInTheDocument();
});

test("the times are those of the outlet, and unknown names are left out", async () => {
  const back = refund(refundedCroissant.lines, {
    createdAt: "2026-12-19T16:10:00.000Z",
  });
  openReceipt({
    sale: sale({
      ...drawn.sale,
      outletId: denpasar.id,
      staffId: "gone",
      deviceId: "gone",
      refunds: [back],
    }),
    refunds: [back],
  });

  await findTitle();

  expect(
    await screen.findByText(
      "Sab, 19 Des 2026, 20.42 WITA · Kopi Senja · Denpasar · Pesanan 38",
    ),
  ).toBeInTheDocument();
  // After midnight there, and before it here.
  expect(rowsOf("Refund")[0][0]).toBe("20 Des, 00.10 WITA");
  expect(
    screen.getByText(
      "Hari bisnis 19 Des 2026 · masuk ke server 19 Des 22.40 WITA",
    ),
  ).toBeInTheDocument();
});

test("a refund of a till names all its items and the till", async () => {
  const both = refund(
    [
      {
        saleLineId: coffee.id,
        itemName: "Es Kopi Susu Gula Aren",
        quantity: 2,
        amount: 54_000,
        stockAction: "waste",
        costAmount: null,
      },
      { ...refundedCroissant.lines[0], stockAction: "return_to_stock" },
    ],
    {
      deviceId: till.id,
      staffName: "Sari Lestari",
      kind: "cash",
      tenderId: cash.tenderId,
      tenderName: cash.name,
      referenceNumber: null,
      reason: "other",
    },
  );
  const unknown = refund([refundedCroissant.lines[0]], {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0602",
    deviceId: "gone",
  });
  openReceipt({
    sale: sale({ refunds: [both, unknown] }),
    refunds: [both, unknown],
  });
  await findTitle();

  await waitFor(() =>
    expect(rowsOf("Refund").map((row) => row.slice(1))).toEqual([
      [
        "Es Kopi Susu Gula Aren × 2Dibuang, stok tidak kembaliCroissant Cokelat Almond dengan Taburan Gula Halus × 1Stok dikembalikan",
        "Tunai",
        "Lainnya",
        "Sari LestariKasir B",
        "-Rp 82.000",
      ],
      [
        "Croissant Cokelat Almond dengan Taburan Gula Halus × 1Dibuang, stok tidak kembali",
        "Kartu di mesin EDCRef. 771188",
        "Kualitas buruk",
        "Rina Wijaya",
        "-Rp 28.000",
      ],
    ]),
  );
});

test("a refund shows its note and why it has to be checked", async () => {
  const odd = refund(refundedCroissant.lines, {
    reason: "other",
    note: "Pelanggan salah pesan",
    flags: ["quantity_exceeded", "totals_mismatch"],
  });
  const newer = refund(refundedCroissant.lines, {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0602",
    flags: ["from_a_newer_api"] as unknown as Refund["flags"],
  });
  openReceipt({
    sale: sale({ refunds: [odd, newer] }),
    refunds: [odd, newer],
  });
  await findTitle();

  await waitFor(() =>
    expect(rowsOf("Refund").map((row) => row[3])).toEqual([
      "LainnyaPelanggan salah pesanPerlu dicekjumlah item melebihi sisanya dan total tidak cocok",
      "Kualitas burukPerlu dicekmasalah lain",
    ]),
  );
});

test("the amounts of a refund are there before its details, and these can fail", async () => {
  const { released, release } = hold();
  let isBroken = true;
  const { user } = openReceipt(drawn);
  apiServer.use(
    http.get("/api/refunds/:refundId", async () => {
      await released;
      return isBroken ? fail(400, "E-100008") : undefined;
    }),
  );
  await findTitle();

  expect(rowsOf("Refund")).toEqual([
    ["19 Des, 19.58", "", "", "Kualitas buruk", "", "-Rp 28.000"],
  ]);
  release();

  expect(
    await cardOf("Refund").findByText("Rincian refund belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(rowsOf("Item")).toHaveLength(2);
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  await waitFor(() => expect(rowsOf("Refund")[0][4]).toContain("Rina Wijaya"));
  expect(screen.getByRole("heading", { name: "Refund" })).toHaveFocus();
});

test("the way back leads to the list as it was", async () => {
  const { user, router } = openReceipt({
    url: `/reports/transactions?outletId=${bintaro.id}&from=2026-12-19&to=2026-12-19&method=edc_card`,
  });

  await user.click(await screen.findByRole("link", { name: "BTR-B-000470" }));
  await findTitle();
  await user.click(screen.getByRole("link", { name: "Transaksi" }));

  expect(await screen.findAllByRole("rowheader")).toHaveLength(2);
  expect(router.state.location.search).toEqual({
    outletId: bintaro.id,
    from: "2026-12-19",
    to: "2026-12-19",
    method: "edc_card",
  });
});

const notFound = { name: "Struk ini tidak ditemukan", level: 1 };

test.each([
  ["Transaksi", "above"],
  ["Lihat transaksi", "in the card"],
])(
  "an address without a receipt says so, and %s %s leads to the list",
  async (name) => {
    const { user, router } = openReceipt({
      url: "/reports/transactions/0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0999",
    });

    expect(await screen.findByRole("heading", notFound)).toBeInTheDocument();
    expect(
      screen.getByText(
        "Tautannya mungkin salah, atau struk ini dari outlet yang tidak bisa kamu buka. Periksa lagi tautannya, atau cari di daftar transaksi.",
      ),
    ).toBeInTheDocument();
    await user.click(
      within(screen.getByRole("main")).getByRole("link", { name }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/reports/transactions"),
    );
  },
);

test("an address without a receipt still says so while it asks again", async () => {
  const { asked, untilIdle } = openReceipt({
    url: "/reports/transactions/0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0999",
  });
  await screen.findByRole("heading", notFound);
  await untilIdle();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/sales/:saleId", async () => {
      await released;
      return undefined;
    }),
  );
  asked.length = 0;

  vi.setSystemTime("2026-12-20T08:33:00.000Z");
  window.dispatchEvent(new Event("visibilitychange"));

  await waitFor(() => expect(asked.join()).toContain("/api/sales/"));
  expect(screen.getByRole("heading", notFound)).toBeInTheDocument();
  release();
  await untilIdle();
  expect(screen.getByRole("heading", notFound)).toBeInTheDocument();
});

test("an address that is no id asks for nothing", async () => {
  const { asked, untilIdle } = openReceipt({
    url: "/reports/transactions/BTR-B-000470",
  });

  expect(await screen.findByRole("heading", notFound)).toBeInTheDocument();
  await untilIdle();
  expect(asked.join()).not.toContain("/api/sales");
});

test("without the right to see sales there is no receipt", async () => {
  const { asked, untilIdle } = openReceipt({
    user: { permissions: without("sales.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.join()).not.toContain("/api/sales");
});

test.each([
  { part: "the receipt", address: "/api/sales/:saleId" },
  { part: "the list of outlets", address: "/api/outlets" },
])("when $part does not come the page asks again", async ({ address }) => {
  let isBroken = true;
  const { user } = openReceipt();
  apiServer.use(
    http.get(address, () => (isBroken ? fail(400, "E-100008") : undefined)),
  );

  expect(
    await screen.findByRole("heading", { name: "Struk belum bisa dibuka" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Refund" }),
  ).not.toBeInTheDocument();
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  await waitFor(() => expect(rowsOf("Item")).toHaveLength(2));
  expect(await findTitle()).toHaveFocus();
});

test("a receipt of an outlet that is new to the person needs the list once more", async () => {
  const { user } = openReceipt({ outlets: [kemang] });

  await screen.findByRole("heading", { name: "Struk belum bisa dibuka" });
  apiServer.use(
    http.get("/api/outlets", () => ok([bintaro, kemang], { total: 2 })),
  );
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(
    await screen.findByText(/^Sab, 19 Des 2026, 19\.42 · Kopi Senja · Bintaro/),
  ).toBeInTheDocument();
});

const refundButton = () => screen.queryByRole("button", { name: "Refund" });

test("a refund is offered as long as something is left", async () => {
  const { user } = openReceipt(drawn);
  await findTitle();

  const button = refundButton();
  expect(button).toBeInTheDocument();
  await user.click(button as HTMLElement);

  expect(
    await screen.findByRole("dialog", { name: "Refund struk BTR-B-000470" }),
  ).toBeInTheDocument();
});

test("nothing is left of a receipt that was paid back, also when it was free", async () => {
  openReceipt({
    sale: sale({
      status: "refunded",
      lines: [
        saleLine(1, "Air putih", 1, 0, { refundedQuantity: 1 }),
        { ...croissant, refundedQuantity: 1, refundedAmount: 28_000 },
      ],
    }),
  });

  await findTitle();

  expect(
    cardOf("Item").getByText("Direfund", { selector: "span" }),
  ).toBeVisible();
  expect(refundButton()).not.toBeInTheDocument();
});

test("a role without the right to refund only reads", async () => {
  openReceipt({ user: { permissions: without("sales.refund") } });

  await findTitle();

  expect(rowsOf("Item")).toHaveLength(2);
  expect(refundButton()).not.toBeInTheDocument();
});

test("while the subscription is over the button says why nothing happens", async () => {
  const { subscriptionStatus } = session();
  const { user } = openReceipt({
    user: {
      subscriptionStatus: {
        ...subscriptionStatus,
        state: "read_only",
        sellingAllowed: false,
      },
    },
  });
  await findTitle();

  const button = screen.getByRole("button", { name: "Refund" });
  expect(button).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(button);

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
