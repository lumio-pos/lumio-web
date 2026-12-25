import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { openReceipt } from "../../../testing/open-receipt.ts";
import { bintaro } from "../../../testing/outlets.ts";
import { allPermissions, without } from "../../../testing/permissions.ts";
import { product } from "../../../testing/products.ts";
import { session } from "../../../testing/session.ts";
import { openShift } from "../../../testing/shifts.ts";
import {
  card,
  cash,
  coffee,
  croissant,
  outletTenders,
  refund,
  sale,
  saleLine,
  saleShift,
  saleShiftId,
  serviceLines,
  topUp,
  transfer,
} from "../../../testing/transactions.ts";

type Page = ReturnType<typeof openReceipt>;

const findDrawer = () =>
  screen.findByRole("dialog", { name: "Refund struk BTR-B-000470" });
const refundButton = () => screen.findByRole("button", { name: "Refund" });

async function openDrawer(answers?: Parameters<typeof openReceipt>[0]) {
  const page = openReceipt(answers);
  await openAgain(page);
  return page;
}

async function openAgain({ user }: Page) {
  await user.click(await refundButton());
  await within(await findDrawer()).findByText("Total refund");
}

const item = (name: RegExp) => screen.getByRole("checkbox", { name });
const field = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`${label}$`) });
const quantity = () => screen.getByRole("textbox", { name: /^Jumlah/ });
const reference = () =>
  screen.getByRole("textbox", { name: "No. referensi (opsional)" });
// While it is busy its name says so first.
const submit = () => screen.getByRole("button", { name: /Refund\sRp/ });

async function choose({ user }: Page, label: string, option: string) {
  await user.click(field(label));
  await user.click(await screen.findByRole("option", { name: option }));
}

async function type({ user }: Page, input: HTMLElement, text: string) {
  await user.clear(input);
  if (text) await user.type(input, text);
}

/** One of the two coffees, which goes to waste. */
async function fillOneCoffee(page: Page) {
  await page.user.click(item(/^Es Kopi/));
  await type(page, quantity(), "1");
  await choose(page, "Stok", "Buang, sudah dibuat");
  await choose(page, "Alasan", "Kualitas buruk");
}

const oneCoffee = {
  id: "00000001-7b3c-8d2e-9c1a-5e4f6a7b0470",
  lines: [{ saleLineId: coffee.id, quantity: 1, stockAction: "waste" }],
  reason: "quality_issue",
  tenderId: card.tenderId,
  shiftId: null,
  referenceNumber: null,
  note: null,
};

const findToast = (text: RegExp) => screen.findByText(text);
const isClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

test("pays back a part, and the receipt behind it follows", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  await page.user.type(reference(), " 771188 ");

  expect(textOf(submit())).toBe("Refund Rp 27.000");
  expect(screen.getByText(/^Termasuk PBJT\sRp\s2\.455$/)).toBeInTheDocument();
  await page.user.click(submit());

  expect(
    await findToast(/^Refund\sRp\s27\.000\stersimpan$/),
  ).toBeInTheDocument();
  await isClosed();
  expect(page.sent).toEqual([{ ...oneCoffee, referenceNumber: "771188" }]);
  expect(
    screen.getByRole("heading", { name: "Struk BTR-B-000470" }),
  ).toHaveFocus();
  expect(
    await screen.findByText("Es Kopi Susu Gula Aren × 1"),
  ).toBeInTheDocument();
  expect(screen.getByText("Refund sebagian")).toBeInTheDocument();
  expect(screen.getByText(/^Rp\s55\.000$/)).toBeInTheDocument();
});

test("nothing is chosen for the person, and what is missing says so", async () => {
  const page = await openDrawer();
  expect(item(/^Es Kopi/)).toHaveAccessibleName(
    "Es Kopi Susu Gula Aren · Rp\u00a054.000",
  );
  expect(item(/^Es Kopi/)).toHaveFocus();
  expect(item(/^Es Kopi/)).not.toBeChecked();
  expect(item(/^Croissant/)).not.toBeChecked();
  expect(textOf(submit())).toBe("Refund Rp 0");

  await page.user.click(submit());

  expect(
    screen.getByRole("group", { name: "Item yang direfund" }),
  ).toHaveAccessibleDescription("Pilih item yang direfund.");
  expect(field("Alasan")).toHaveAccessibleDescription("Pilih alasan.");
  expect(item(/^Es Kopi/)).toHaveFocus();

  await page.user.click(item(/^Croissant/));
  expect(screen.queryByText("Pilih item yang direfund.")).toBeNull();
  expect(field("Stok")).toHaveTextContent("Pilih stoknya");
  await choose(page, "Alasan", "Item salah");
  await page.user.click(submit());

  expect(field("Stok")).toHaveAccessibleDescription("Pilih stoknya.");
  expect(field("Stok")).toHaveFocus();
  expect(page.sent).toEqual([]);
});

test("the last item that is left is chosen, and the others cannot be", async () => {
  await openDrawer({
    sale: sale({
      status: "partially_refunded",
      lines: [
        coffee,
        { ...croissant, refundedQuantity: 1, refundedAmount: 28_000 },
      ],
      refunds: [refund([], { totalAmount: 28_000 })],
    }),
  });

  expect(item(/^Es Kopi/)).toBeChecked();
  expect(quantity()).toHaveValue("2");
  expect(quantity()).toHaveAccessibleName("Jumlah (dari 2)");
  expect(field("Stok")).toHaveTextContent("Pilih stoknya");
  expect(item(/^Croissant/)).not.toBeChecked();
  expect(item(/^Croissant/)).toHaveAccessibleName(croissant.itemName);
  expect(
    within(await findDrawer()).getByText("Sudah direfund"),
  ).toBeInTheDocument();
  expect(textOf(submit())).toBe("Refund Rp 54.000");
});

/** The refund is stored, and nobody hears of it. */
function loseNextAnswer({ pay }: Page) {
  apiServer.use(
    http.post(
      "/api/sales/:saleId/refunds",
      async ({ request }) => {
        await pay(request);
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
}

const noAnswer = () => screen.findByRole("alert");

test("a refund whose answer was lost is paid once", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  loseNextAnswer(page);

  await page.user.click(submit());

  expect(await noAnswer()).toBeInTheDocument();
  expect(quantity()).toHaveValue("1");
  expect(textOf(submit())).toBe("Refund Rp 27.000");
  // The page behind it knows of the refund by now.
  await page.untilIdle();
  await page.user.click(submit());

  expect(
    await findToast(/^Refund\sRp\s27\.000\stersimpan$/),
  ).toBeInTheDocument();
  expect(page.sent).toEqual([oneCoffee, oneCoffee]);
  expect(page.stored.size).toBe(1);
});

test("a refund that never arrived is paid by the next press", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  apiServer.use(
    http.post("/api/sales/:saleId/refunds", () => HttpResponse.error(), {
      once: true,
    }),
  );

  await page.user.click(submit());
  await noAnswer();
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent).toEqual([oneCoffee]);
  expect(page.stored.size).toBe(1);
});

test("a drawer that is opened again after a lost answer knows of the refund", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  loseNextAnswer(page);
  await page.user.click(submit());
  await noAnswer();

  await page.user.click(screen.getByRole("button", { name: "Batal" }));
  await page.user.click(await screen.findByRole("button", { name: "Buang" }));
  await isClosed();
  expect(
    await screen.findByText("Es Kopi Susu Gula Aren × 1"),
  ).toBeInTheDocument();
  await openAgain(page);

  expect(item(/^Es Kopi/)).toHaveAccessibleName(
    "Es Kopi Susu Gula Aren · Rp\u00a027.000",
  );
  await page.user.click(item(/^Es Kopi/));
  expect(quantity()).toHaveAccessibleName("Jumlah (dari 1)");
  await choose(page, "Stok", "Kembali ke stok");
  await choose(page, "Alasan", "Kualitas buruk");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.stored.size).toBe(2);
  expect(page.sent[1]).toMatchObject({
    id: "00000002-7b3c-8d2e-9c1a-5e4f6a7b0470",
    lines: [{ quantity: 1, stockAction: "return_to_stock" }],
  });
});

test("a return to the tab after a lost answer pays nothing on top", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  loseNextAnswer(page);
  await page.user.click(submit());
  await noAnswer();

  await page.comeBackAt("2026-12-20T08:32:00.000Z");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.stored.size).toBe(1);
});

test("other values after a lost answer pay nothing on top", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  loseNextAnswer(page);
  await page.user.click(submit());
  await noAnswer();

  await type(page, quantity(), "2");
  await page.user.click(submit());

  expect(
    await screen.findByText(
      "Struk ini sudah direfund. Tutup, lalu cek refund yang tersimpan sebelum membuat yang baru.",
    ),
  ).toBeInTheDocument();
  expect(page.stored.size).toBe(1);
});

test("a refund from another tab in the meantime is not paid on top", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  await page.pay(
    new Request("http://localhost/", {
      method: "POST",
      body: JSON.stringify({ ...oneCoffee, reason: "wrong_item" }),
    }),
  );

  await page.user.click(submit());

  expect(
    await screen.findByText(/^Struk ini sudah direfund\./),
  ).toBeInTheDocument();
  expect(page.stored.size).toBe(1);
});

test("a double press sends one refund, and until it is there nothing changes", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  const { released, release } = hold();
  apiServer.use(
    http.post("/api/sales/:saleId/refunds", async ({ request }) => {
      await released;
      return page.pay(request);
    }),
  );

  await page.user.dblClick(submit());

  expect(quantity()).toHaveAttribute("readonly");
  expect(field("Stok")).toHaveAttribute("aria-disabled", "true");
  await page.user.keyboard("{Escape}");
  await page.user.click(screen.getByRole("button", { name: "Tutup" }));
  await page.user.click(submit());
  expect(await findDrawer()).toBeInTheDocument();
  release();

  await findToast(/tersimpan$/);
  await isClosed();
  expect(page.sent).toHaveLength(1);
});

test("the toast names the amount that the API paid", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  apiServer.use(
    http.post("/api/sales/:saleId/refunds", () =>
      ok(refund([], { totalAmount: 26_999 })),
    ),
  );

  await page.user.click(submit());

  expect(
    await findToast(/^Refund\sRp\s26\.999\stersimpan$/),
  ).toBeInTheDocument();
});

test("refunds in part add up to the item, to the rupiah", async () => {
  const page = await openDrawer({
    sale: sale({ lines: [saleLine(1, "Donat", 3, 10_000)] }),
  });
  const amounts: string[] = [];

  for (let left = 3; left > 0; left -= 1) {
    if (left < 3) await openAgain(page);
    expect(quantity()).toHaveValue(String(left));
    await type(page, quantity(), "1");
    await choose(page, "Stok", "Kembali ke stok");
    await choose(page, "Alasan", "Pelanggan mengembalikan");
    amounts.push(textOf(submit()));
    await page.user.click(submit());
    await isClosed();
    await page.untilIdle();
  }

  expect(amounts).toEqual([
    "Refund Rp 3.333",
    "Refund Rp 3.334",
    "Refund Rp 3.333",
  ]);
  expect([...page.stored.values()].map((paid) => paid.totalAmount)).toEqual([
    3_333, 3_334, 3_333,
  ]);
  expect(screen.queryByRole("button", { name: "Refund" })).toBeNull();
}, 20_000);

test("several items go in one refund, a free one too", async () => {
  const water = saleLine(3, "Air putih", 1, 0);
  const page = await openDrawer({
    sale: sale({ lines: [coffee, croissant, water] }),
  });
  await page.user.click(item(/^Croissant/));
  await page.user.click(item(/^Air putih/));
  const fieldsOf = (name: string) =>
    within(screen.getByRole("group", { name }));
  for (const name of [croissant.itemName, water.itemName]) {
    await page.user.click(
      fieldsOf(name).getByRole("button", { name: /Stok$/ }),
    );
    await page.user.click(
      await screen.findByRole("option", { name: "Kembali ke stok" }),
    );
  }
  await choose(page, "Alasan", "Salah input kasir");
  expect(textOf(submit())).toBe("Refund Rp 28.000");
  await page.user.click(submit());

  await findToast(/^Refund\sRp\s28\.000\stersimpan$/);
  expect(page.sent[0].lines).toEqual([
    { saleLineId: croissant.id, quantity: 1, stockAction: "return_to_stock" },
    { saleLineId: water.id, quantity: 1, stockAction: "return_to_stock" },
  ]);
});

test.each(["", "0", "3", "1,5", "-1", "dua"])(
  "no more goes back than is left: %j",
  async (text) => {
    const page = await openDrawer();
    await fillOneCoffee(page);
    await type(page, quantity(), text);
    expect(textOf(submit())).toBe("Refund Rp 0");

    await page.user.click(submit());

    expect(quantity()).toHaveAccessibleDescription("Isi 1 sampai 2.");
    expect(quantity()).toHaveFocus();
    expect(page.sent).toEqual([]);
  },
);

test("when a till paid back meanwhile, the item says so and the rest still can", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  await type(page, quantity(), "2");
  await page.pay(
    new Request("http://localhost/", {
      method: "POST",
      body: JSON.stringify({ ...oneCoffee, id: "of the till" }),
    }),
  );

  await page.user.click(submit());

  await waitFor(() =>
    expect(item(/^Es Kopi/)).toHaveAccessibleDescription(
      "Jumlah yang bisa direfund sudah berubah. Cek lagi.",
    ),
  );
  expect(item(/^Es Kopi/)).toHaveFocus();
  await waitFor(() =>
    expect(quantity()).toHaveAccessibleName("Jumlah (dari 1)"),
  );
  await type(page, quantity(), "1");
  await page.user.click(submit());

  await findToast(/^Refund\sRp\s27\.000\stersimpan$/);
  expect(page.stored.size).toBe(2);
});

test("another reason needs a note", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  expect(
    screen.getByRole("textbox", { name: "Catatan (opsional)" }),
  ).toBeInTheDocument();
  await choose(page, "Alasan", "Lainnya");
  const note = screen.getByRole("textbox", { name: "Catatan" });

  await page.user.click(submit());
  expect(note).toHaveAccessibleDescription(
    "Tulis catatan untuk alasan lainnya.",
  );
  expect(note).toHaveFocus();
  await page.user.type(note, " salah meja ");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent).toEqual([
    { ...oneCoffee, reason: "other", note: "salah meja" },
  ]);
});

const bayu = openShift(bintaro, {
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0303",
  openedBy: { id: "bayu", name: "Bayu Pratama" },
});
const paidInCash = sale({
  tenders: [{ ...cash, id: "1", amount: 82_000, tenderedAmount: 100_000 }],
});

test("cash comes from the shift of the sale while that is open", async () => {
  const page = await openDrawer({
    sale: paidInCash,
    shifts: [bayu, saleShift],
  });
  await fillOneCoffee(page);
  expect(field("Shift")).toHaveTextContent("Sari Lestari · Kasir B");
  expect(
    screen.getByText(
      "Tunai keluar dari laci shift yang dipilih. Hanya shift yang masih buka di Kopi Senja · Bintaro yang bisa dipilih.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("textbox", { name: /referensi/ }),
  ).not.toBeInTheDocument();

  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent).toEqual([
    { ...oneCoffee, tenderId: cash.tenderId, shiftId: saleShiftId },
  ]);
});

test("when the shift of the sale is over, the person chooses among several", async () => {
  const nameless = openShift(bintaro, {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0304",
    openedBy: { id: "gone", name: null },
    deviceName: "Kasir C",
  });
  const page = await openDrawer({ sale: paidInCash, shifts: [bayu, nameless] });
  await fillOneCoffee(page);
  await page.user.click(submit());

  expect(field("Shift")).toHaveAccessibleDescription("Pilih shift.");
  expect(page.sent).toEqual([]);
  await choose(page, "Shift", "Kasir C");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent[0].shiftId).toBe(nameless.id);
});

test("only the open shifts of the outlet are asked for", async () => {
  const { asked } = await openDrawer();

  expect(asked).toContain(
    `/api/shifts?outletId=${bintaro.id}&status=open&limit=200`,
  );
});

test("the only open shift is chosen", async () => {
  await openDrawer({ sale: paidInCash, shifts: [bayu] });

  expect(field("Shift")).toHaveTextContent("Bayu Pratama · Kasir A");
});

test("without an open shift no cash goes out, and another method does", async () => {
  const page = await openDrawer({ sale: paidInCash, shifts: [] });
  await fillOneCoffee(page);

  expect(field("Shift")).toHaveTextContent("Tidak ada");
  expect(field("Shift")).toHaveAccessibleDescription(
    "Pilih metode selain tunai.",
  );
  expect(
    screen.getByText(
      "Tidak ada shift yang buka di Kopi Senja · Bintaro, jadi tunai tidak bisa dikeluarkan. Bayar kembali lewat transfer bank atau metode lain.",
    ),
  ).toBeInTheDocument();
  expect(submit()).toHaveAttribute("aria-disabled", "true");
  await page.user.click(submit());
  await page.user.type(quantity(), "{Enter}");
  expect(page.sent).toEqual([]);

  await choose(page, "Bayar kembali lewat", "Transfer bank");
  expect(
    screen.getByText(
      "Ambil dari bukti transfer. Nomor ini dicari saat mencocokkan pembayaran di Tutup hari.",
    ),
  ).toBeInTheDocument();
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent).toEqual([{ ...oneCoffee, tenderId: transfer.tenderId }]);
});

test("a shift that closes meanwhile is refused at its field", async () => {
  const page = await openDrawer({
    sale: paidInCash,
    shifts: [saleShift, bayu],
  });
  await fillOneCoffee(page);
  page.offered.shifts = [bayu];

  await page.user.click(submit());

  await waitFor(() =>
    expect(field("Shift")).toHaveAccessibleDescription(
      "Shift ini sudah ditutup. Pilih shift lain atau metode selain tunai.",
    ),
  );
  await waitFor(() => expect(field("Shift")).toHaveTextContent("Pilih shift"));
  await page.user.click(submit());
  expect(field("Shift")).toHaveAccessibleDescription("Pilih shift.");
  await choose(page, "Shift", "Bayu Pratama · Kasir A");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.stored.size).toBe(1);
  expect(page.sent.map(({ id }) => id)).toEqual([oneCoffee.id, oneCoffee.id]);
});

const withoutCard = outletTenders.filter(({ id }) => id !== card.tenderId);

test("a method that is turned off meanwhile is refused at its field", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  page.offered.tenders = withoutCard;

  await page.user.click(submit());

  await waitFor(() =>
    expect(field("Bayar kembali lewat")).toHaveAccessibleDescription(
      "Metode ini tidak dipakai lagi di outlet ini. Pilih yang lain.",
    ),
  );
  await waitFor(() =>
    expect(field("Bayar kembali lewat")).toHaveTextContent("Pilih metode"),
  );
});

test("a method that the outlet no longer takes is not chosen at the start", async () => {
  const page = await openDrawer({ tenders: withoutCard });
  await fillOneCoffee(page);
  expect(field("Bayar kembali lewat")).toHaveTextContent("Pilih metode");

  await page.user.click(submit());

  expect(field("Bayar kembali lewat")).toHaveAccessibleDescription(
    "Pilih metode.",
  );
  expect(page.sent).toEqual([]);
});

test("without the right to see methods those of the sale are offered", async () => {
  const page = await openDrawer({
    sale: sale({
      tenders: [
        { ...card, id: "1", amount: 40_000 },
        { ...card, id: "2", amount: 22_000 },
        { ...transfer, id: "3", amount: 20_000 },
      ],
    }),
    user: { permissions: without("selling-settings.view") },
  });

  await page.user.click(field("Bayar kembali lewat"));

  expect((await screen.findAllByRole("option")).map(textOf)).toEqual([
    "Kartu di mesin EDC",
    "Transfer bank",
  ]);
  expect(page.asked.join()).not.toContain("/tenders");
});

test("without the right to see shifts no cash goes out", async () => {
  const page = await openDrawer({
    sale: paidInCash,
    user: { permissions: without("shifts.view") },
  });

  expect(
    screen.getByText(
      "Kamu tidak punya akses ke daftar shift. Bayar kembali lewat metode lain.",
    ),
  ).toBeInTheDocument();
  expect(submit()).toHaveAttribute("aria-disabled", "true");
  expect(page.asked.join()).not.toContain("/api/shifts");
});

test("what belongs to the other method does not go along", async () => {
  const page = await openDrawer();
  await fillOneCoffee(page);
  await page.user.click(reference());
  await page.user.paste("7".repeat(65));
  await page.user.click(submit());
  expect(reference()).toHaveAccessibleDescription(/Maksimal 64 karakter\./);

  await choose(page, "Bayar kembali lewat", "Tunai");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent).toEqual([
    { ...oneCoffee, tenderId: cash.tenderId, shiftId: saleShiftId },
  ]);
});

test.each([
  {
    code: "E-110011" as const,
    status: 403,
    text: "Peranmu tidak lagi bisa membuat refund. Isianmu tetap ada di sini.",
  },
  {
    code: "E-100010" as const,
    status: 403,
    text: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  {
    code: "E-400001" as const,
    status: 404,
    text: "Struk ini berubah. Tutup, lalu muat ulang halaman.",
  },
])(
  "after $code the input stays and the reason stands above it",
  async ({ code, status, text }) => {
    const page = await openDrawer();
    await fillOneCoffee(page);
    apiServer.use(
      http.post("/api/sales/:saleId/refunds", () => fail(status, code)),
    );

    await page.user.click(submit());

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent("Refund belum tersimpan");
    expect(banner).toHaveTextContent(text);
    expect(quantity()).toHaveValue("1");
    expect(field("Alasan")).toHaveTextContent("Kualitas buruk");
  },
);

test("the form stays when the outlets of the person change", async () => {
  const page = await openDrawer();
  await page.user.type(reference(), "771188");
  const input = reference();
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, outletIds: [bintaro.id] })),
    ),
  );

  await page.comeBackAt("2026-12-20T07:33:00.000Z");
  // The list of the new outlets starts empty, and then the page knows none.
  await waitFor(() => expect(page.asked.join()).toContain("/api/outlets?"));
  await page.untilIdle();

  expect(input).toBeInTheDocument();
  expect(input).toHaveValue("771188");
});

test("after a refund Beranda reads the sales, the shifts and the stock again", async () => {
  apiServer.use(http.get("/api/stock-alerts", () => ok([], { total: 0 })));
  const page = openReceipt({ url: "/" });
  const { user, router, asked, untilIdle } = page;
  const untilAllIsRead = async () => {
    await waitFor(() =>
      expect(asked.map((address) => address.split("?")[0])).toEqual(
        expect.arrayContaining([
          "/api/reports/sales-summary",
          "/api/reports/item-sales",
          "/api/shifts",
          "/api/stock-alerts",
        ]),
      ),
    );
    await untilIdle();
  };
  await untilAllIsRead();
  await act(() =>
    router.navigate({
      to: "/reports/transactions/$saleId",
      params: { saleId: sale().id },
    }),
  );
  await openAgain(page);
  await fillOneCoffee(page);
  await user.click(submit());
  await isClosed();
  await untilIdle();
  asked.length = 0;

  await user.click(screen.getByRole("link", { name: "Beranda" }));

  // They are less than a minute old, so only the refund has them read again.
  await untilAllIsRead();
});

test("the form waits for what it chooses from, and can ask again", async () => {
  let isBroken = true;
  const { released, release } = hold();
  const { user } = openReceipt();
  apiServer.use(
    http.get("/api/shifts", async () => {
      await released;
      return isBroken ? fail(400, "E-100008") : undefined;
    }),
  );
  await user.click(await refundButton());
  const drawer = within(await findDrawer());
  expect(drawer.getByText("Memuat")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Refund\sRp/ })).toBeNull();
  release();

  expect(
    await drawer.findByRole("heading", { name: "Refund belum bisa dibuat" }),
  ).toBeInTheDocument();
  isBroken = false;
  await user.click(drawer.getByRole("button", { name: "Coba lagi" }));

  expect(await drawer.findByText("Total refund")).toBeInTheDocument();
});

const [topUpAmount, topUpFee] = topUp;
const topUpItem = product("0001", "Isi saldo", {
  id: topUpAmount.itemId,
  saleKind: "pass_through",
  updatedAt: "2026-12-19T03:00:00.000Z",
});
const [withdrawalAmount, withdrawalFee] = serviceLines(
  5,
  "Tarik tunai",
  200_000,
  5_000,
);
const withdrawalItem = product("0002", "Tarik tunai", {
  id: withdrawalAmount.itemId,
  saleKind: "cash_withdrawal",
  updatedAt: "2026-12-19T03:00:00.000Z",
});
const withTopUp = sale({ lines: [croissant, topUpAmount, topUpFee] });

/** Of one line, because each has a field like it. */
async function chooseFor(
  { user }: Page,
  name: string,
  label: string,
  option: string,
) {
  const fields = within(screen.getByRole("group", { name }));
  await user.click(
    fields.getByRole("button", { name: new RegExp(`${label}$`) }),
  );
  await user.click(await screen.findByRole("option", { name: option }));
}

test("a failed top-up asks where the money went, and only its fee was a sale", async () => {
  const page = await openDrawer({
    sale: sale({ lines: [topUpAmount, topUpFee] }),
    catalogue: [topUpItem],
  });
  expect(item(/uang titipan/)).toHaveAccessibleName(
    "Isi saldo, uang titipan · Rp\u00a0100.000",
  );
  expect(item(/biaya/)).toHaveAccessibleName(
    "Isi saldo, biaya · Rp\u00a02.500",
  );
  await page.user.click(item(/uang titipan/));
  await page.user.click(item(/biaya/));
  expect(screen.queryByRole("button", { name: /Stok$/ })).toBeNull();
  await choose(page, "Alasan", "Salah input kasir");
  await page.user.click(submit());
  expect(field("Uang titipan")).toHaveAccessibleDescription(
    "Pilih ke mana uangnya.",
  );
  expect(field("Potongan supplier")).toHaveAccessibleDescription(
    "Pilih potongannya.",
  );

  await chooseFor(
    page,
    "Isi saldo, uang titipan",
    "Uang titipan",
    "Kembali ke toko",
  );
  await chooseFor(page, "Isi saldo, biaya", "Potongan supplier", "Tidak ada");
  await page.user.click(submit());

  await findToast(/^Refund\sRp\s102\.500\stersimpan$/);
  expect(page.sent[0].lines).toEqual([
    {
      saleLineId: topUpAmount.id,
      quantity: 1,
      stockAction: "return_to_stock",
    },
    { saleLineId: topUpFee.id, quantity: 1, stockAction: "return_to_stock" },
  ]);
});

test("money that is gone and a fee that was charged are sent as waste", async () => {
  const page = await openDrawer({ sale: withTopUp, catalogue: [topUpItem] });
  await page.user.click(item(/uang titipan/));
  await page.user.click(item(/biaya/));
  await choose(page, "Uang titipan", "Sudah hilang");
  await choose(page, "Potongan supplier", "Tetap kena");
  await choose(page, "Alasan", "Salah input kasir");
  await page.user.click(submit());

  await findToast(/tersimpan$/);
  expect(page.sent[0].lines).toEqual([
    { saleLineId: topUpAmount.id, quantity: 1, stockAction: "waste" },
    { saleLineId: topUpFee.id, quantity: 1, stockAction: "waste" },
  ]);
});

const onTill = "Refund tarik tunai di kasir, karena uang di laci ikut berubah.";
const notKnown =
  "Jenis layanan ini tidak bisa dicek dari sini. Refund di kasir.";

test("a cash withdrawal is for the till, and the rest of the receipt is not", async () => {
  const page = await openDrawer({
    sale: sale({ lines: [withdrawalAmount, withdrawalFee, croissant] }),
    catalogue: [withdrawalItem],
  });
  for (const name of [/uang titipan/, /biaya/]) {
    expect(item(name)).toHaveAccessibleDescription(onTill);
    await page.user.click(item(name));
    expect(item(name)).not.toBeChecked();
  }
  // The only one that is left here.
  expect(item(/^Croissant/)).toBeChecked();
  await choose(page, "Stok", "Kembali ke stok");
  await choose(page, "Alasan", "Item salah");
  await page.user.click(submit());

  await findToast(/^Refund\sRp\s28\.000\stersimpan$/);
  expect(page.sent[0].lines).toEqual([
    { saleLineId: croissant.id, quantity: 1, stockAction: "return_to_stock" },
  ]);
});

test("a receipt of a cash withdrawal alone cannot be paid back here", async () => {
  const page = await openDrawer({
    sale: sale({ lines: [withdrawalAmount, withdrawalFee] }),
    catalogue: [withdrawalItem],
  });

  expect(submit()).toHaveAttribute("aria-disabled", "true");
  expect(submit()).toHaveAccessibleDescription(
    "Tidak ada item yang bisa direfund di sini.",
  );
  await page.user.click(submit());
  expect(page.sent).toEqual([]);
});

test("without the right to see the catalogue a service is for the till", async () => {
  const page = await openDrawer({
    sale: withTopUp,
    catalogue: [topUpItem],
    user: { permissions: without("catalogue.view") },
  });

  expect(item(/uang titipan/)).toHaveAccessibleDescription(notKnown);
  expect(item(/biaya/)).toHaveAccessibleDescription(notKnown);
  expect(item(/^Croissant/)).toBeChecked();
  expect(page.asked.join()).not.toContain("/api/items");
});

test.each([
  { name: "is gone", status: 404, code: "E-210009" as const },
  { name: "may no longer be seen", status: 403, code: "E-110011" as const },
])("a service whose item $name is for the till", async ({ status, code }) => {
  const page = openReceipt({ sale: withTopUp });
  apiServer.use(http.get("/api/items/:itemId", () => fail(status, code)));
  await openAgain(page);

  expect(item(/uang titipan/)).toHaveAccessibleDescription(notKnown);
  expect(item(/biaya/)).toHaveAccessibleDescription(notKnown);
});

test("a service whose item changed after the sale is for the till", async () => {
  const page = await openDrawer({
    sale: withTopUp,
    // It can have been a cash withdrawal when it was sold.
    catalogue: [{ ...topUpItem, updatedAt: "2026-12-19T12:42:01.000Z" }],
  });

  expect(item(/uang titipan/)).toHaveAccessibleDescription(notKnown);
  await page.user.click(item(/uang titipan/));
  expect(item(/uang titipan/)).not.toBeChecked();
});

test("the form waits for what the service is, and can ask again", async () => {
  let isBroken = true;
  const { released, release } = hold();
  const { user } = openReceipt({ sale: withTopUp, catalogue: [topUpItem] });
  apiServer.use(
    http.get("/api/items/:itemId", async () => {
      await released;
      return isBroken ? fail(400, "E-100008") : undefined;
    }),
  );
  await user.click(await refundButton());
  const drawer = within(await findDrawer());
  expect(drawer.getByText("Memuat")).toBeInTheDocument();
  expect(drawer.queryByRole("checkbox")).toBeNull();
  release();

  expect(
    await drawer.findByRole("heading", { name: "Refund belum bisa dibuat" }),
  ).toBeInTheDocument();
  expect(drawer.queryByRole("checkbox")).toBeNull();
  isBroken = false;
  await user.click(drawer.getByRole("button", { name: "Coba lagi" }));

  expect(await drawer.findByText("Total refund")).toBeInTheDocument();
  expect(item(/uang titipan/)).toHaveAccessibleDescription("");
});

test("a receipt without a service asks for no item", async () => {
  const { asked } = await openDrawer();

  expect(asked.join()).not.toContain("/api/items");
});
