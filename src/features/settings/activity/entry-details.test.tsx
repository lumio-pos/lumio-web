import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { auditEvent, pinLock, priceChange } from "../../../testing/activity.ts";
import { apiServer, ok } from "../../../testing/api-server.ts";
import { happyHour } from "../../../testing/discounts.ts";
import { hold } from "../../../testing/hold.ts";
import { now } from "../../../testing/now.ts";
import { openActivity } from "../../../testing/open-activity.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { kemang } from "../../../testing/outlets.ts";
import { andi, everybody } from "../../../testing/people.ts";
import { without } from "../../../testing/permissions.ts";
import { milkCoffee, product } from "../../../testing/products.ts";
import { cashierRole } from "../../../testing/roles.ts";
import { session } from "../../../testing/session.ts";
import { beans, milk } from "../../../testing/stock.ts";

/** Opens the details of the first entry, in a browser in Jakarta. */
async function openEntry(
  entry: AuditEvent,
  options: Parameters<typeof openActivity>[1] = {},
) {
  vi.stubEnv("TZ", "Asia/Jakarta");
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  const app = openActivity(`?eventId=${entry.id}`, {
    events: [entry],
    ...options,
  });
  const drawer = within(await screen.findByRole("dialog"));
  await app.untilIdle();
  /** What changed, from what, and to what. */
  const readChanges = () =>
    drawer
      .getAllByRole("rowheader")
      .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
  const readFacts = () => {
    const values = drawer.getAllByRole("definition").map(textOf);
    return drawer
      .getAllByRole("term")
      .map((label, index) => [textOf(label), values[index]]);
  };
  return { ...app, drawer, readChanges, readFacts };
}

test("the front of receipt numbers has a name in the details", async () => {
  const { readChanges } = await openEntry(
    auditEvent("outlet.update", {
      entityId: kemang.id,
      before: { receiptPrefix: "FUTURA" },
      after: { receiptPrefix: null },
    }),
  );

  expect(readChanges()).toEqual([
    ["Awalan nomor nota", "FUTURA", "Dibuat tablet"],
  ]);
});

test("a price that changed shows both and leads on to the product", async () => {
  const { drawer, readChanges, readFacts } = await openEntry(priceChange);

  expect(
    drawer.getByRole("heading", { name: "Harga jual diubah" }),
  ).toBeVisible();
  expect(drawer.getByText("Rina Wijaya · 20 Des 2026, 14.10")).toBeVisible();
  expect(readChanges()).toEqual([["Harga jual", "Rp 22.000", "Rp 23.000"]]);
  expect(readFacts()).toEqual([
    ["Produk", "Es Kopi Susu Gula Aren"],
    ["Diubah oleh", "Rina Wijaya"],
    ["Lewat", "Back office"],
    ["Waktu", "20 Des 2026, 14.10.22"],
  ]);
  expect(drawer.getByRole("heading", { name: "Produk ini" })).toBeVisible();
  expect(
    drawer.getByText(
      "Lihat siapa saja yang pernah mengubah Es Kopi Susu Gula Aren, atau buka produknya untuk mengganti harga lagi.",
    ),
  ).toBeVisible();
  expect(drawer.getByRole("link", { name: "Buka produk" })).toHaveAttribute(
    "href",
    `/products/${milkCoffee.id}`,
  );
});

test("a lock that a tablet reported tells what happened", async () => {
  const { drawer, readFacts } = await openEntry(pinLock);

  expect(
    drawer.getByRole("heading", { name: "PIN staf terkunci" }),
  ).toBeVisible();
  expect(
    drawer.getByText("Tablet Kasir bar · 20 Des 2026, 13.47"),
  ).toBeVisible();
  expect(
    drawer.getByText(
      "PIN Andi Pratama salah 10 kali di tablet Kasir bar, jadi PIN itu dikunci. Tablet mencatatnya sendiri, tanpa nama orang yang menekan PIN.",
    ),
  ).toBeVisible();
  expect(drawer.queryByRole("table")).not.toBeInTheDocument();
  expect(readFacts()).toEqual([
    ["Staf", "Andi Pratama"],
    ["Kejadian", "Terkunci sampai PIN diganti"],
    ["PIN dikunci", "Ya"],
    ["Dicatat oleh", "Tablet Kasir bar"],
    ["Waktu", "20 Des 2026, 13.47.05"],
  ]);
  expect(
    drawer.getByText(
      "Atur PIN baru di detail staf supaya Andi bisa masuk lagi.",
    ),
  ).toBeVisible();
  expect(drawer.getByRole("link", { name: "Buka staf" })).toHaveAttribute(
    "href",
    `/staff?staffId=${andi.id}`,
  );
});

test("a lock that changed nothing does not say that the PIN was locked", async () => {
  const { drawer, readFacts } = await openEntry({
    ...pinLock,
    after: { event: "hard_lock", applied: false },
  });

  expect(
    drawer.getByRole("heading", { name: "PIN staf salah 10 kali" }),
  ).toBeVisible();
  expect(
    drawer.getByText(
      "PIN Andi Pratama salah 10 kali di tablet Kasir bar. Tidak ada yang berubah. Tablet mencatatnya sendiri, tanpa nama orang yang menekan PIN.",
    ),
  ).toBeVisible();
  expect(readFacts().slice(0, 3)).toEqual([
    ["Staf", "Andi Pratama"],
    ["Kejadian", "10 kali salah PIN"],
    ["PIN dikunci", "Tidak, tidak ada yang berubah"],
  ]);
});

test("a lock of 15 minutes does not say whether it locked the profile", async () => {
  const { drawer, readFacts } = await openEntry({
    ...pinLock,
    after: { event: "timed_lock", applied: false },
  });

  expect(
    drawer.getByRole("heading", { name: "PIN staf terkunci" }),
  ).toBeVisible();
  expect(readFacts().slice(0, 3)).toEqual([
    ["Staf", "Andi Pratama"],
    ["Kejadian", "Terkunci 15 menit"],
    ["Dicatat oleh", "Tablet Kasir bar"],
  ]);
});

test("a lock of an unknown event shows no code", async () => {
  const { drawer, readFacts } = await openEntry({
    ...pinLock,
    after: { event: "soft_lock", applied: false },
  });

  expect(
    drawer.getByRole("heading", { name: "PIN staf terkunci" }),
  ).toBeVisible();
  expect(readFacts()).toEqual([
    ["Staf", "Andi Pratama"],
    ["Kejadian", "Tidak ditampilkan"],
    ["Dicatat oleh", "Tablet Kasir bar"],
    ["Waktu", "20 Des 2026, 13.47.05"],
  ]);
});

test("a deleted cost shows what it was", async () => {
  const { drawer, readFacts } = await openEntry(
    auditEvent("expense.delete", {
      before: {
        outletId: kemang.id,
        businessDate: "2026-12-01",
        kind: "wages",
        amount: 1_500_000,
        note: "Gaji Desember",
      },
    }),
  );

  expect(
    drawer.getByRole("heading", { name: "Menghapus pengeluaran" }),
  ).toBeVisible();
  expect(readFacts()).toEqual(
    expect.arrayContaining([
      ["Jenis", "Gaji"],
      ["Nominal", "Rp 1.500.000"],
      ["Catatan", "Gaji Desember"],
    ]),
  );
});

test.each([
  ["expense.create", "after", "Mencatat pengeluaran"],
  ["expense.delete", "before", "Menghapus pengeluaran"],
])(
  "the details of a hidden cost of %s hold no amount",
  async (action, side, title) => {
    const { drawer, readFacts } = await openEntry(
      auditEvent(action, {
        [side]: {
          outletId: kemang.id,
          businessDate: "2026-12-01",
          isCostHidden: true,
        },
      }),
    );

    expect(drawer.getByRole("heading", { name: title })).toBeVisible();
    expect(readFacts()).toEqual([
      ["Pengeluaran", "Rincian disembunyikan"],
      ["Tanggal bisnis", "1 Des 2026"],
      ["Di outlet", "Kopi Senja · Kemang"],
      ["Dicatat oleh", "Rina Wijaya"],
      ["Lewat", "Back office"],
      ["Waktu", expect.any(String)],
    ]);
  },
);

test("the details of a hidden cost of the whole business name no outlet", async () => {
  const { readFacts } = await openEntry(
    auditEvent("expense.create", {
      after: { outletId: null, businessDate: "2026-12-01", isCostHidden: true },
    }),
  );

  expect(readFacts().slice(0, 3)).toEqual([
    ["Pengeluaran", "Rincian disembunyikan"],
    ["Tanggal bisnis", "1 Des 2026"],
    ["Dicatat oleh", "Rina Wijaya"],
  ]);
});

test.each([false, "true"])(
  "a cost whose isCostHidden is %j shows its values and not the field",
  async (isCostHidden) => {
    const { readFacts } = await openEntry(
      auditEvent("expense.create", {
        after: {
          outletId: null,
          businessDate: "2026-12-01",
          kind: "rent",
          amount: 2_000_000,
          note: null,
          isCostHidden,
        },
      }),
    );

    expect(readFacts().slice(0, 4)).toEqual([
      ["Jenis", "Sewa"],
      ["Nominal", "Rp 2.000.000"],
      ["Tanggal bisnis", "1 Des 2026"],
      ["Dicatat oleh", "Rina Wijaya"],
    ]);
  },
);

test("a cancelled invitation shows whose it was", async () => {
  const entityId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8ce1";
  const cancelled = auditEvent("invitation.cancel", {
    entityId,
    before: { status: "pending" },
    after: { status: "cancelled" },
  });
  const invited = auditEvent("invitation.create", {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9520",
    entityId,
    after: { staffId: andi.id },
  });
  const { drawer, readFacts } = await openEntry(cancelled, {
    events: [cancelled, invited],
  });

  expect(readFacts()[0]).toEqual(["Staf", "Andi Pratama"]);
  expect(drawer.getByRole("link", { name: "Buka staf" })).toHaveAttribute(
    "href",
    `/staff?staffId=${andi.id}`,
  );
});

const inPast = "Lihat siapa saja yang pernah mengubah Andi Pratama.";
test("a lock asks for a new PIN only while that helps", async () => {
  const { drawer } = await openEntry(pinLock, {
    people: everybody.map((person) => ({ ...person, lockState: "none" })),
  });

  expect(drawer.getByText(inPast)).toBeVisible();
});

test("a role that may not set a PIN is not asked for one", async () => {
  const { drawer } = await openEntry(pinLock, {
    permissions: without("staff.manage"),
  });

  expect(drawer.getByText(inPast)).toBeVisible();
});

test("nobody is sent to change a price that he cannot change now", async () => {
  const { subscriptionStatus } = session();
  const { drawer } = await openEntry(priceChange, {
    subscriptionStatus: { ...subscriptionStatus, sellingAllowed: false },
  });

  expect(
    drawer.getByText(
      "Lihat siapa saja yang pernah mengubah Es Kopi Susu Gula Aren.",
    ),
  ).toBeVisible();
});

const shiftId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b98aa";

test.each([
  ["goods", "Barang"],
  ["open_price", "Harga diketik"],
  ["pass_through", "Titipan"],
  ["cash_withdrawal", "Tarik tunai"],
])("a product of the kind %s has its word", async (saleKind, name) => {
  const { readFacts } = await openEntry(
    auditEvent("item.create", {
      entityId: milkCoffee.id,
      after: { saleKind },
    }),
  );

  expect(readFacts()[1]).toEqual(["Jenis", name]);
});

test.each([{ before: { isCostChanged: false } }, { before: {} }])(
  "another cost shows that it changed, but no amount",
  async ({ before }) => {
    const { drawer, readChanges } = await openEntry(
      auditEvent("item.update", {
        entityId: milkCoffee.id,
        before,
        after: { isCostChanged: true },
      }),
    );

    expect(
      drawer.getByRole("heading", { name: "Harga modal diubah" }),
    ).toBeVisible();
    expect(readChanges()).toEqual([
      ["Harga modal", "Tidak dicatat", "Tidak dicatat"],
    ]);
  },
);

const readHappyHour = http.get("*/api/discounts/:discountId", () =>
  ok(happyHour),
);

test("an offer of free units shows its numbers, products and days", async () => {
  apiServer.use(readHappyHour);
  const { readFacts } = await openEntry(
    auditEvent("discount.create", {
      entityId: happyHour.id,
      after: {
        kind: "buy_get",
        startsOn: "2026-12-20",
        endsOn: "2026-12-31",
        buyQuantity: 2,
        getQuantity: 1,
        itemIds: [milkCoffee.id],
      },
    }),
  );

  expect(readFacts()).toEqual(
    expect.arrayContaining([
      ["Jenis", "Beli X gratis Y"],
      ["Jumlah beli", "2"],
      ["Jumlah gratis", "1"],
      ["Produk", "Es Kopi Susu Gula Aren"],
      ["Tanggal mulai", "20 Des 2026"],
      ["Tanggal akhir", "31 Des 2026"],
    ]),
  );
});

test("a discount without a first or a last day has no limit", async () => {
  apiServer.use(readHappyHour);
  const { readChanges } = await openEntry(
    auditEvent("discount.update", {
      entityId: happyHour.id,
      before: { startsOn: null, endsOn: "2026-12-31" },
      after: { startsOn: "2026-12-20", endsOn: null },
    }),
  );

  expect(readChanges()).toEqual([
    ["Tanggal mulai", "Tidak dibatasi", "20 Des 2026"],
    ["Tanggal akhir", "31 Des 2026", "Tidak dibatasi"],
  ]);
});

test.each([
  ["stock_purchase", "Belanja stok"],
  ["expense", "Biaya toko"],
  ["bank_deposit", "Setor ke bank"],
  ["owner_withdrawal", "Diambil pemilik"],
  ["float_added", "Tambah uang kembalian"],
  ["cash_withdrawal", "Tarik tunai"],
])("cash that moved because of %s has its word", async (reason, name) => {
  const { readFacts } = await openEntry(
    auditEvent("cash_movement.create", { after: { shiftId, reason } }),
  );

  expect(readFacts()[0]).toEqual(["Alasan", name]);
});

test("a count shows the differences and the tablets that were behind", async () => {
  const { readFacts } = await openEntry(
    auditEvent("stock_count.create", {
      after: {
        pendingDeviceCount: 1,
        lines: [
          { itemId: milk.id, countedQuantity: "11500", difference: "-500" },
          { itemId: beans.id, countedQuantity: "2000", difference: "0" },
        ],
      },
    }),
  );

  expect(readFacts().slice(0, 2)).toEqual([
    [
      "Rincian",
      "Susu UHT full cream · 11.500 ml · selisih −500 ml\nBiji kopi house blend · 2.000 g · selisih 0 g",
    ],
    ["Tablet belum sinkron", "1"],
  ]);
});

test("what is odd about a sale or a shift has its words", async () => {
  const { readFacts } = await openEntry(
    auditEvent("shift.close", {
      after: {
        shiftId,
        countedCash: 1_250_000,
        applied: false,
        flags: ["ops_after_close", "staff_lacked_permission", "new_flag"],
      },
    }),
  );

  expect(readFacts().slice(0, 3)).toEqual([
    ["Kas dihitung", "Rp 1.250.000"],
    ["Hitungan kas dipakai", "Tidak"],
    [
      "Perlu dicek",
      "Masuk setelah shift ditutup\nKasir tidak punya izin\nMasalah lain",
    ],
  ]);
});

test("a refund of which only the cash counts says so", async () => {
  const { readFacts } = await openEntry(
    auditEvent("refund.create", {
      after: {
        applied: false,
        payload: { saleId: shiftId },
        refundedAt: "2026-12-20T07:28:00.000Z",
        flags: ["unknown_reference"],
      },
    }),
  );

  expect(readFacts().slice(0, 3)).toEqual([
    ["Waktu refund", "20 Des 2026, 14.28"],
    ["Refund tersimpan", "Tidak, hanya kasnya yang dihitung"],
    ["Perlu dicek", "Data tidak dikenal"],
  ]);
});

test("a shift that was closed from the back office shows why", async () => {
  const { readFacts } = await openEntry(
    auditEvent("shift.force_close", {
      after: { forceCloseNote: "Tablet rusak", closeSource: "back_office" },
    }),
  );

  expect(readFacts().slice(0, 2)).toEqual([
    ["Ditutup lewat", "Back office"],
    ["Alasan", "Tablet rusak"],
  ]);
});

test("what the web app does not know shows without an id or a secret", async () => {
  const { drawer, readChanges, readFacts } = await openEntry(
    auditEvent("loyalty_rule.update", {
      before: {
        pointsPerVisit: 1,
        ownerId: andi.id,
        apiToken: "s3cret",
        limits: { daily: 5 },
        version: 3,
      },
      after: {
        pointsPerVisit: 2,
        ownerId: milkCoffee.id,
        apiToken: "s4cret",
        limits: null,
        version: 4,
      },
    }),
  );

  expect(drawer.getByRole("heading", { name: "Mengubah data" })).toBeVisible();
  const hidden = "Tidak ditampilkan";
  expect(readChanges()).toEqual([
    ["Data lain (pointsPerVisit)", "1", "2"],
    ["Data lain (ownerId)", hidden, hidden],
    ["Data lain (apiToken)", hidden, hidden],
    ["Data lain (limits)", hidden, "Kosong"],
  ]);
  expect(readFacts()).toEqual([
    ["Diubah oleh", "Rina Wijaya"],
    ["Lewat", "Back office"],
    ["Waktu", "20 Des 2026, 14.32.00"],
    ["Kode aktivitas", "loyalty_rule.update"],
  ]);
  // Nothing says what it is, so there is nothing to do about it.
  expect(drawer.queryByText("Lihat semua riwayatnya")).not.toBeInTheDocument();
});

test("a field that is called like a secret never shows what it holds", async () => {
  const names = [
    "pin",
    "password",
    "clientSecret",
    "apiToken",
    "enrolmentCode",
    "recoveryHash",
    "apiKey",
    "uploadProof",
    "averageCost",
  ];
  const { readFacts } = await openEntry(
    auditEvent("loyalty_rule.create", {
      after: Object.fromEntries(names.map((name) => [name, "4711"])),
    }),
  );

  expect(readFacts().slice(0, names.length)).toEqual(
    names.map((name) => [`Data lain (${name})`, "Tidak ditampilkan"]),
  );
});

test("a line whose item nobody can name shows no id", async () => {
  const { readFacts } = await openEntry(
    auditEvent("stock_receipt.create", {
      after: { lines: [{ itemId: milkCoffee.id, quantity: "2" }] },
    }),
    { permissions: without("catalogue.view") },
  );

  expect(readFacts()[0]).toEqual(["Rincian", "Tidak ditampilkan · 2"]);
});

test("a role has a line for each right that came or went", async () => {
  const { drawer, readChanges, readFacts } = await openEntry(
    auditEvent("role.update", {
      entityId: cashierRole.id,
      before: { permissions: ["sales.sell", "stock.view"] },
      after: { permissions: ["sales.sell", "audit.view", "loyalty.manage"] },
    }),
  );

  expect(drawer.getByRole("heading", { name: "Izin diubah" })).toBeVisible();
  expect(readChanges()).toEqual([
    ["Melihat stok", "Ya", "Tidak"],
    ["Melihat riwayat aktivitas", "Tidak", "Ya"],
    ["Izin lain (loyalty.manage)", "Tidak", "Ya"],
  ]);
  expect(readFacts()[0]).toEqual(["Peran", "Kasir"]);
});

test("a text of the receipt keeps its lines", async () => {
  const { drawer, readChanges } = await openEntry(
    auditEvent("receipt_settings.update", {
      entityId: kemang.id,
      before: { headerText: null, paperWidth: "mm58" },
      after: { headerText: "Kopi Senja\nBuka 07.00", paperWidth: "mm80" },
    }),
  );

  expect(
    drawer.getByRole("heading", { name: "Mengubah struk outlet" }),
  ).toBeVisible();
  expect(readChanges()).toEqual([
    ["Lebar kertas", "58 mm", "80 mm"],
    ["Teks atas struk", "Kosong", "Kopi Senja\nBuka 07.00"],
  ]);
});

test("a long delivery reads its names in one go", async () => {
  const items = Array.from({ length: 12 }, (_, index) =>
    product(String(index).padStart(2, "0"), `Bahan ${index + 1}`, {
      unit: "kg",
    }),
  );
  const { readFacts, asked } = await openEntry(
    auditEvent("stock_receipt.create", {
      after: {
        outletId: kemang.id,
        lines: items.map(({ id }) => ({ itemId: id, quantity: "1.5" })),
      },
    }),
    { items },
  );

  const [label, lines] = readFacts()[0];
  expect(label).toBe("Rincian");
  expect(lines.split("\n")).toEqual(
    items.map(({ name }) => `${name} · 1,5 kg`),
  );
  // The row names the first one, and read it before the drawer was there.
  expect(asked.filter((url) => url.startsWith("/api/items/"))).toEqual([
    `/api/items/${items[0].id}`,
  ]);
  expect(asked.filter((url) => url.startsWith("/api/items?"))).toHaveLength(1);
});

test("a long delivery names the items beyond the end of the list too", async () => {
  // The list is read up to 1,000 items, so the last six are not in it.
  const items = Array.from({ length: 1_006 }, (_, index) =>
    product("", `Barang ${index + 1}`, {
      id: `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b${String(index).padStart(4, "0")}`,
    }),
  );
  const delivered = items.slice(-12);
  const { readFacts } = await openEntry(
    auditEvent("stock_receipt.create", {
      after: {
        outletId: kemang.id,
        lines: delivered.map(({ id }) => ({ itemId: id, quantity: "3" })),
      },
    }),
    { items },
  );

  // These take a second round of requests.
  await waitFor(() =>
    expect(readFacts()[0][1].split("\n")).toEqual(
      delivered.map(({ name }) => `${name} · 3 pcs`),
    ),
  );
});

test("a record that is gone has no page to open, but still a history", async () => {
  const { drawer, readFacts } = await openEntry(
    auditEvent("item.create", {
      entityId: milkCoffee.id,
      after: { name: "Kopi Susu", price: 18_000 },
    }),
    { items: [] },
  );

  // The name that it had then.
  expect(readFacts().slice(0, 2)).toEqual([
    ["Produk", "Kopi Susu"],
    ["Harga jual", "Rp 18.000"],
  ]);
  expect(drawer.queryByRole("link")).not.toBeInTheDocument();
  expect(
    drawer.getByRole("button", { name: "Lihat semua riwayatnya" }),
  ).toBeVisible();
});

const newBeans = auditEvent("item.create", {
  entityId: beans.id,
  after: { name: beans.name, unit: "g", isIngredient: true },
});
const beansPhoto = auditEvent("item_photo.upload", { entityId: beans.id });

test.each([
  ["Menambah bahan baku", newBeans],
  [
    "Mengubah bahan baku",
    auditEvent("item.update", {
      entityId: beans.id,
      before: { isStocked: false, isActive: false },
      after: { isStocked: true, isActive: true },
    }),
  ],
  ["Mengunggah foto bahan baku", beansPhoto],
  [
    "Menghapus foto bahan baku",
    auditEvent("item_photo.delete", { entityId: beans.id }),
  ],
  [
    "Mencatat bahan baku terbuang",
    auditEvent("waste_entry.create", {
      after: { itemId: beans.id, quantity: "5" },
    }),
  ],
  // Several items share the word for all of them.
  [
    "Menghitung stok item",
    auditEvent("stock_count.create", {
      after: {
        lines: [beans, milk].map(({ id }) => ({
          itemId: id,
          countedQuantity: "5",
        })),
      },
    }),
  ],
])("the title of an entry about ingredients is %s", async (title, entry) => {
  const { drawer } = await openEntry(entry);

  expect(drawer.getByRole("heading", { name: title })).toBeVisible();
});

test("a new ingredient has its word before its item has come", async () => {
  const { released, release } = hold();
  const { untilIdle } = openActivity(`?eventId=${newBeans.id}`, {
    events: [newBeans],
  });
  apiServer.use(
    http.get("/api/items/:itemId", async () => {
      await released;
      return ok(beans);
    }),
  );

  expect(
    await screen.findByRole("dialog", { name: "Menambah bahan baku" }),
  ).toBeVisible();
  release();
  await untilIdle();
});

test("an entry opens from its row with the word of its item", async () => {
  const { released, release } = hold();
  const { user } = openActivity("", {
    events: [
      auditEvent("item.update", {
        entityId: beans.id,
        before: { name: "Biji kopi", unit: "kg" },
        after: { name: beans.name, unit: "g" },
      }),
    ],
  });
  apiServer.use(
    http.get("/api/items/:itemId", async () => {
      await released;
      return ok(beans);
    }),
  );
  const row = await screen.findByRole("rowheader");
  expect(within(row).queryByRole("link")).not.toBeInTheDocument();

  release();
  await user.click(await screen.findByRole("link", { name: /mengubah nama/ }));
  expect(
    await screen.findByRole("dialog", { name: "Mengubah bahan baku" }),
  ).toBeVisible();
});

test("an entry opens by its address once it has the word of its item", async () => {
  const { released, release } = hold();
  const { untilIdle } = openActivity(`?eventId=${beansPhoto.id}`, {
    events: [beansPhoto],
  });
  apiServer.use(
    http.get("/api/items/:itemId", async () => {
      await released;
      return ok(beans);
    }),
  );
  await screen.findByRole("rowheader");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  release();
  expect(
    await screen.findByRole("dialog", { name: "Mengunggah foto bahan baku" }),
  ).toBeVisible();
  await untilIdle();
});

test("a long recipe opens before the names of its ingredients have come", async () => {
  const ingredients = Array.from({ length: 12 }, (_, index) =>
    product(String(80 + index), `Bahan ${index + 1}`, { isIngredient: true }),
  );
  const { released, release } = hold();
  const { user, untilIdle } = openActivity("", {
    events: [
      auditEvent("recipe_version.create", {
        after: {
          itemId: milkCoffee.id,
          lines: ingredients.map(({ id }) => ({
            ingredientId: id,
            quantity: "5",
          })),
        },
      }),
    ],
    items: [milkCoffee, ...ingredients],
  });
  // The other handler answers after this one.
  apiServer.use(http.get("/api/items", () => released));

  await user.click(await screen.findByRole("link", { name: /mengubah resep/ }));
  expect(
    await screen.findByRole("dialog", { name: "Mengubah resep produk" }),
  ).toBeVisible();
  release();
  await untilIdle();
});

test("a product that is an ingredient today was added as a product", async () => {
  const { drawer, readFacts } = await openEntry(
    auditEvent("item.create", {
      entityId: milkCoffee.id,
      after: { name: milkCoffee.name, isIngredient: false },
    }),
    { items: [{ ...milkCoffee, isIngredient: true }] },
  );

  expect(
    drawer.getByRole("heading", { name: "Menambah produk" }),
  ).toBeVisible();
  expect(readFacts().slice(0, 2)).toEqual([
    ["Produk", milkCoffee.name],
    ["Bahan baku", "Tidak"],
  ]);
});

test("the line of an ingredient has its own word, whoever reads it", async () => {
  const { readFacts } = await openEntry(newBeans, {
    permissions: without("catalogue.view"),
  });

  expect(readFacts()).toEqual([
    ["Bahan baku", "Biji kopi house blend"],
    ["Satuan", "g"],
    ["Dicatat oleh", "Rina Wijaya"],
    ["Lewat", "Back office"],
    ["Waktu", "20 Des 2026, 14.32.00"],
  ]);
});

test("the section of an ingredient has its own word", async () => {
  const { drawer } = await openEntry(beansPhoto);

  expect(drawer.getByRole("heading", { name: "Bahan baku ini" })).toBeVisible();
});

test("the history of a record takes the place of the other filters", async () => {
  const { drawer, user, router, asked } = await openEntry(priceChange);

  await user.click(
    drawer.getByRole("button", { name: "Lihat semua riwayatnya" }),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(router.state.location.search).toEqual({
    entityType: "item",
    entityId: milkCoffee.id,
  });
  expect(
    await screen.findByRole("button", { name: `${milkCoffee.name} Data` }),
  ).toBeVisible();
  expect(asked.at(-1)).toContain(`entityId=${milkCoffee.id}`);
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Riwayat aktivitas" }),
    ).toHaveFocus(),
  );
});

test("Back and the close button both return to the row", async () => {
  const { user, router, untilIdle } = openActivity("", {
    events: [priceChange],
  });
  const row = await screen.findByRole("link", { name: /mengubah harga/ });
  await untilIdle();

  await user.click(row);
  const drawer = await screen.findByRole("dialog");
  expect(router.state.location.search).toEqual({ eventId: priceChange.id });
  await user.click(within(drawer).getByRole("button", { name: "Tutup" }));

  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(row).toHaveFocus());
});

test("an address whose entry is not in the list says so", async () => {
  const { user, router } = openActivity(`?eventId=${andi.id}`);

  const drawer = await screen.findByRole("dialog", {
    name: "Catatan tidak ditemukan",
  });
  await user.click(
    within(drawer).getByRole("button", { name: "Lihat daftar" }),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(router.state.location.search).toEqual({});
  expect(
    screen.getByRole("table", { name: "Riwayat aktivitas" }),
  ).toBeVisible();
});
