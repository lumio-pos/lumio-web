import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  StockCountCreate,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { skipped } from "../../testing/item-import.ts";
import { textOf } from "../../testing/open-home.tsx";
import {
  openProducts,
  pickPhoto as pickFile,
} from "../../testing/open-products.ts";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { bottledTea, product, water } from "../../testing/products.ts";
import { level, listLevels, stockCount } from "../../testing/stock.ts";

const url = "/products/import";
const importUrl = "/api/items/import";
const columns =
  "Nama;Barcode;Kategori;Harga jual;Harga modal;Satuan;Stok;PBJT;Jenis";

/** A file as the desktop cashier writes it. */
const csv = (...rows: string[]) =>
  new File([`\uFEFF${[columns, ...rows].join("\r\n")}\r\n`], "produk.csv");
const many = (count: number, rest = ";;Sembako;1500;1200;pcs;0;tidak;barang") =>
  Array.from({ length: count }, (_, index) => `Barang ${index + 1}${rest}`);

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const findButton = (name: string) => screen.findByRole("button", { name });
const title = (name: string) => screen.getByRole("heading", { name });
const findDone = () => screen.findByText(/^Impor selesai/);
/** The rows that the table shows, with their price. */
const rows = () =>
  within(screen.getByRole("table", { name: "Rincian per baris" }))
    .getAllByRole("row")
    .slice(1)
    .map(textOf);

/** Opens the page and chooses this file. */
async function openWithFile(
  file: File,
  options: Parameters<typeof openProducts>[1] = {},
) {
  const page = openProducts(url, options);
  await findButton("Pilih file");
  await pickFile(page.user, file);
  return page;
}

async function show(user: UserEvent, filter: string) {
  await user.click(screen.getByRole("button", { name: /Hasil/ }));
  await user.click(await screen.findByRole("option", { name: filter }));
}

/** Lets one of the next calls fail. The first one is 1. */
function failCall(number: number, answer = () => fail(503, "E-100004")) {
  let calls = 0;
  apiServer.use(
    http.post(importUrl, () => {
      calls += 1;
      // Without an answer here, the API of the test gives one.
      return calls === number ? answer() : undefined;
    }),
  );
}

/** What every outlet has. A count of the page adds to it. */
function keepStock(levels: StockLevel[] = []) {
  let stored = levels;
  const counts: ({ outletId: string } & StockCountCreate)[] = [];
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", ({ request, params }) => {
      const { result, meta } = listLevels(
        stored.filter(({ outletId }) => outletId === params.outletId),
        new URL(request.url),
      );
      return ok(result, meta);
    }),
    http.post<{ outletId: string }, StockCountCreate>(
      "/api/outlets/:outletId/stock-counts",
      async ({ request, params: { outletId } }) => {
        const body = await request.json();
        counts.push({ outletId, ...body });
        const counted = body.lines.map(({ itemId, countedQuantity }) => ({
          ...level(water, countedQuantity),
          outletId,
          itemId,
        }));
        stored = [...stored, ...counted];
        return ok(stockCount({ id: body.id, outletId }));
      },
    ),
  );
  return counts;
}

const quantities = ({ lines }: StockCountCreate) =>
  lines.map(({ countedQuantity }) => countedQuantity);

test("a file of the desktop comes in with all its rows, and a second time it changes nothing", async () => {
  const { user, sentImports } = openProducts(url, {
    products: [],
    categories: [],
  });
  await findButton("Pilih file");
  expect(document.title).toBe("Impor produk · Lumio");
  await pickFile(user, csv(...many(260)));

  expect(
    await screen.findByText(
      "Pemeriksaan selesai. 260 baru, 0 berubah, 0 dilewati.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("1 kategori baru: Sembako.")).toBeInTheDocument();
  await user.click(button("Impor 260 produk"));

  expect(await findDone()).toHaveTextContent(
    "Impor selesai. 260 produk masuk. Produk muncul di kasir setelah tablet sinkron.",
  );
  expect(title("Hasil impor")).toHaveFocus();
  expect(screen.getByRole("link", { name: "Lihat produk" })).toHaveAttribute(
    "href",
    "/products",
  );
  expect(sentImports.map((sent) => [sent.isDryRun, sent.rows.length])).toEqual([
    [true, 250],
    [true, 10],
    [false, 250],
    [false, 10],
  ]);
  expect(sentImports[0].rows[0]).toEqual({
    name: "Barang 1",
    categoryName: "Sembako",
    price: 1500,
    costAmount: "1200",
    unit: "pcs",
    isStocked: true,
    isTaxed: false,
    saleKind: "goods",
  });

  await pickFile(user, csv(...many(260)));
  expect(
    await screen.findByText("Tidak ada yang perlu diimpor"),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "260 produk di file ini sudah ada di Lumio dan isinya sama.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Impor/ })).toBeNull();
});

test("every row says what becomes of it", async () => {
  const { user, sentImports } = await openWithFile(
    csv(
      "Gula Pasir 1 kg;8998866200318;Sembako;18500;16500;pcs;20;tidak;barang",
      `${water.name};${water.barcode};;6500;;;;;`,
      `${bottledTea.name};${bottledTea.barcode};;8000;;;;;`,
      "Es Cendol;;;;;;;tidak;",
      "Kue Nastar;;Menu Lebaran;50000;;;;tidak;",
      ";;;5000;;;;tidak;",
      "Gula Merah;8998866200318;;9000;;;;tidak;",
      "Sabun Cuci;8,99887E+12;;4000;;;;tidak;",
    ),
  );

  await findButton("Impor 2 produk");
  expect(screen.getAllByRole("definition").map(textOf)).toEqual([
    "1 produk",
    "Belum ada di Lumio",
    "1 produk",
    "Sudah ada, isinya diperbarui",
    "1 produk",
    "Isinya sudah sama",
    "5 baris",
    "Tidak ikut diimpor",
  ]);
  expect(screen.getByText("1 barcode diubah Excel")).toBeInTheDocument();
  // What needs the person comes first.
  expect(button(/^Dilewati \(5\)/)).toBeInTheDocument();
  expect(rows()).toEqual([
    "Es CendolDilewatiBaris 5Harga jual kosong. Produk baru harus punya harga. Kalau harganya diketik kasir, isi 0, lalu tulis “harga diketik” di kolom Jenis.–",
    "Kue NastarDilewatiBaris 6 · Menu LebaranKategori ini sudah diarsipkan. Aktifkan lagi di Produk › Kategori, atau isi kategori lain.Rp 50.000",
    "Tanpa namaDilewatiBaris 7Nama kosong. Isi kolom Nama.Rp 5.000",
    "Gula MerahDilewatiBaris 8 · 8998866200318Barcode ini sudah ada di baris 2. Hapus salah satu, atau perbaiki barcodenya.Rp 9.000",
    "Sabun CuciDilewatiBaris 9 · 8,99887E+12Excel mengubah barcode ini jadi “8,99887E+12”. Cara memperbaikinya ada di atas.Rp 4.000",
  ]);

  await show(user, "Semua baris (8)");
  expect(rows().slice(0, 3)).toEqual([
    "Gula Pasir 1 kgBaruBaris 2 · 8998866200318 · Sembako · Stok 20Rp 18.500",
    `${water.name}BerubahBaris 3 · ${water.barcode}Rp 6.500Semula Rp 6.000`,
    `${bottledTea.name}TetapBaris 4 · ${bottledTea.barcode}Rp 8.000`,
  ]);

  // Only what changes something goes along.
  await user.click(button("Impor 2 produk"));
  expect(await findDone()).toHaveTextContent(
    "2 produk masuk, 5 baris dilewati.",
  );
  expect(sentImports.map((sent) => sent.rows.length)).toEqual([5, 2]);
  expect(
    screen.getByText(
      "Perbaiki baris yang dilewati di file, lalu pilih file lagi. Baris yang tidak kamu ubah tidak jadi dobel.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("1 barcode diubah Excel")).toBeInTheDocument();
});

test("the rows come in pages, and a filter starts at the first one", async () => {
  const { user } = await openWithFile(csv(...many(60), "Es Cendol;;;;;;;;"));
  await findButton("Impor 60 produk");
  await show(user, "Semua baris (61)");
  await user.click(button("Halaman berikutnya"));
  expect(
    screen.getByText("Menampilkan 51–61 dari 61 baris"),
  ).toBeInTheDocument();

  await show(user, "Baru (60)");
  expect(
    screen.getByText("Menampilkan 1–50 dari 60 baris"),
  ).toBeInTheDocument();
  expect(rows()).toHaveLength(50);
});

test("a file in which no row fits says so", async () => {
  await openWithFile(
    csv("Es Cendol;;;;;;;;", "Kopi;Susu;8991;Minuman;8000;;;;tidak;barang"),
  );

  expect(
    await screen.findByText("Tidak ada baris yang bisa diimpor"),
  ).toBeInTheDocument();
  expect(rows()[1]).toMatch(
    /Baris ini punya lebih banyak isi daripada kolom di baris pertama/,
  );
  expect(screen.queryByRole("button", { name: /^Impor/ })).toBeNull();
});

test("asks about PBJT for the new products whose row says nothing about it", async () => {
  const { user, sentImports } = await openWithFile(
    csv(
      "Gula Pasir;;;18500;;;;;",
      "Kopi Tubruk;;;8000;;;;ya;",
      "Token Listrik;;;50000;;;;;titipan",
      `${water.name};${water.barcode};;6500;;;;;`,
    ),
  );
  const question = await screen.findByRole("radiogroup", {
    name: "Produk baru kena PBJT?",
  });
  expect(question).toHaveAccessibleDescription(
    /^Kolom PBJT kosong atau tidak dikenal untuk 1 produk baru\./,
  );
  await user.click(button("Impor 4 produk"));

  expect(screen.getByText("Pilih salah satu dulu.")).toBeInTheDocument();
  expect(
    within(question).getByRole("radio", { name: "Kena PBJT" }),
  ).toHaveFocus();
  expect(sentImports.map(({ isDryRun }) => isDryRun)).toEqual([true]);

  await user.click(
    within(question).getByRole("radio", { name: "Tidak kena PBJT" }),
  );
  expect(screen.queryByText("Pilih salah satu dulu.")).toBeNull();
  await user.click(button("Impor 4 produk"));

  await findDone();
  expect(
    sentImports[1].rows.map(({ name, isTaxed }) => [name, isTaxed]),
  ).toEqual([
    ["Gula Pasir", false],
    ["Kopi Tubruk", true],
    ["Token Listrik", false],
    [water.name, undefined],
  ]);
});

test("a barcode that seems to have lost its zero waits for a yes", async () => {
  const { user, sentImports } = await openWithFile(
    csv("Sabun Impor;12345678905;;25000;;;;tidak;", "Gula;;;18500;;;;tidak;"),
  );
  await findButton("Impor 1 produk");
  expect(rows()).toEqual([
    "Sabun ImporDilewatiBaris 2 · 12345678905Angka 0 di depan barcode ini sepertinya hilang. Perbaiki di file, atau centang pilihannya sebelum mengimpor.Rp 25.000",
  ]);

  await user.click(
    screen.getByRole("checkbox", {
      name: "Impor juga 1 produk yang barcodenya sepertinya kehilangan angka 0 di depan",
    }),
  );
  await user.click(button("Impor 2 produk"));

  await findDone();
  expect(sentImports[1].rows.map(({ barcode }) => barcode)).toEqual([
    "12345678905",
    undefined,
  ]);

  // The next file needs a yes of its own.
  await pickFile(user, csv("Sampo;10000000009;;9000;;;;tidak;"));
  expect(await screen.findByRole("checkbox")).not.toBeChecked();
});

test("new products that Lumio may have already can be looked at first", async () => {
  await openWithFile(
    csv(
      `${water.name.toUpperCase()};8886008101060;;6000;;;;tidak;`,
      "Teh Kotak 200 ml;8991002100015;;4000;;;;tidak;",
      "Minyak Goreng;;;31000;33500;;10 dus;tidak;",
      "Gula Pasir;;;18500;;;;tidak;",
    ),
    {
      products: [
        water,
        product("10", "Teh Kotak", {
          barcode: "8991002100015",
          isActive: false,
        }),
      ],
    },
  );

  expect(
    await screen.findByText(
      "1 produk baru punya nama yang sama dengan produk di Lumio",
    ),
  ).toBeInTheDocument();
  expect(button(/^Perlu dicek \(3\)/)).toBeInTheDocument();
  expect(rows()).toEqual([
    "AQUA 600 MLBaruBaris 2 · 8886008101060Nama ini sudah dipakai produk lain di Lumio. Kalau produknya sama, samakan barcodenya di file dan di Lumio, supaya tidak jadi dua produk.Rp 6.000",
    "Teh Kotak 200 mlBaruBaris 3 · 8991002100015Barcode ini milik produk yang diarsipkan. Kalau produknya sama, aktifkan lagi dulu di halaman Produk, lalu pilih file ini lagi.Rp 4.000",
    "Minyak GorengBaruBaris 4Harga jual di bawah harga modal. Cek lagi angkanya.Stok “10 dus” tidak terbaca, jadi tidak ikut dicatat.Rp 31.000",
  ]);
  // They come in all the same.
  expect(button("Impor 4 produk")).toBeEnabled();
});

test("a cell that nobody can be sure of is named, and the rest of the row comes in", async () => {
  const { user, sentImports } = await openWithFile(
    csv(
      `${water.name};${water.barcode};;6000;;;;Y;`,
      "Kopi;;;5;;;;tidak;",
      "Tepung;;;12000;;kg;1,250;tidak;",
      "Tarik tunai BCA;;;5000;;;;tidak;tariktunai",
    ),
  );
  await findButton("Impor 3 produk");

  expect(button(/^Perlu dicek \(4\)/)).toBeInTheDocument();
  expect(rows()).toEqual([
    `${water.name}TetapBaris 2 · ${water.barcode}PBJT “Y” tidak dikenal, jadi tidak dipakai. Isi ya atau tidak.Rp 6.000`,
    "KopiBaruBaris 3Harga jual di bawah Rp 100. Cek lagi angkanya, karena Excel bisa mengubah 5.000 jadi 5.Rp 5",
    "TepungBaruBaris 4Stok “1,250” bisa berarti ribuan atau pecahan, jadi tidak ikut dicatat. Tulis seperti 1250 atau 1,25.Rp 12.000",
    "Tarik tunai BCABaruBaris 5Jenis “tariktunai” tidak dikenal, jadi tidak dipakai. Isi barang, harga diketik, titipan, atau tarik tunai.Rp 5.000",
  ]);

  await user.click(button("Impor 3 produk"));
  await findDone();
  expect(
    sentImports[1].rows.map(({ name, isStocked, saleKind }) => [
      name,
      isStocked,
      saleKind,
    ]),
  ).toEqual([
    ["Kopi", undefined, undefined],
    ["Tepung", true, undefined],
    ["Tarik tunai BCA", undefined, undefined],
  ]);
  expect(screen.queryByRole("region", { name: "Stok awal" })).toBeNull();
});

test("a row that makes the API refuse its whole call stays out alone", async () => {
  const { user, sentImports } = openProducts(url);
  await findButton("Pilih file");
  apiServer.use(
    http.post(
      importUrl,
      () => fail(400, "E-100005", { field: "rows.1.name" }),
      { once: true },
    ),
  );
  await pickFile(user, csv(...many(3)));

  await findButton("Impor 2 produk");
  expect(rows()).toEqual([
    "Barang 2DilewatiBaris 3 · Sembako · Stok 0Baris ini tidak bisa diimpor. Tambahkan produknya langsung di halaman Produk.Rp 1.500",
  ]);
  expect(sentImports.map((sent) => sent.rows.map(({ name }) => name))).toEqual([
    ["Barang 1", "Barang 3"],
  ]);
});

test("a row can also be refused after the check has let it pass", async () => {
  const { user } = await openWithFile(csv(...many(3)));
  const start = await findButton("Impor 3 produk");
  apiServer.use(
    http.post(
      importUrl,
      () => fail(400, "E-100005", { field: "rows.1.name" }),
      { once: true },
    ),
  );
  await user.click(start);

  expect(await findDone()).toHaveTextContent(
    "Impor selesai. 2 produk masuk, 1 baris dilewati.",
  );
  expect(rows()).toEqual([
    "Barang 2DilewatiBaris 3 · Sembako · Stok 0Baris ini tidak bisa diimpor. Tambahkan produknya langsung di halaman Produk.Rp 1.500",
  ]);
});

const service = "Token PLN;;;2000;;;;;titipan";

test.each([
  [
    "name",
    service,
    "Ada beberapa produk dengan nama ini di Lumio, jadi tidak jelas mana yang harus diubah. Ubah langsung di halaman Produk.",
  ],
  [
    "price",
    service,
    "Di Lumio ini bahan baku, jadi harga jualnya tidak bisa diisi dari file. Kalau mau dijual, pakai nama lain.",
  ],
  [
    "isTaxed",
    service,
    "Titipan dan tarik tunai tidak kena PBJT. Isi kolom PBJT dengan “tidak”.",
  ],
  [
    "isStocked",
    service,
    "Stok produk ini dilacak, jadi tidak bisa jadi titipan atau tarik tunai. Matikan dulu Lacak stok di produknya.",
  ],
  [
    "isStocked",
    "Token PLN;;;2000;;;0;;",
    "Di Lumio ini titipan atau tarik tunai, jadi tidak punya stok. Kosongkan stoknya di file, atau isi kolom Jenis.",
  ],
  [
    "isIngredient",
    service,
    "Di Lumio ini bahan baku, jadi tidak bisa jadi titipan atau tarik tunai. Pakai nama lain.",
  ],
  [
    "unit",
    service,
    "Baris ini tidak bisa diimpor. Tambahkan produknya langsung di halaman Produk.",
  ],
])(
  "a row that the API skips for its %s says why: %s",
  async (field, row, text) => {
    const { user } = openProducts(url);
    await findButton("Pilih file");
    apiServer.use(
      http.post(importUrl, () =>
        ok({ newCategories: [], rows: [skipped(field)] }),
      ),
    );
    await pickFile(user, csv(row));

    expect(await screen.findByText(text)).toBeInTheDocument();
  },
);

test("a check that stops goes on from there", async () => {
  const { user, sentImports } = openProducts(url);
  await findButton("Pilih file");
  failCall(2);
  await pickFile(user, csv(...many(260)));

  expect(
    await screen.findByText(
      "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Berhenti di 250 dari 260 baris"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("table")).toBeNull();

  // The products that are there already are the last thing it asks for.
  apiServer.use(
    http.get("/api/items", () => HttpResponse.error(), { once: true }),
  );
  await user.click(button("Coba lagi"));
  expect(
    await screen.findByText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Berhenti di 260 dari 260 baris"),
  ).toBeInTheDocument();

  await user.click(button("Coba lagi"));
  await findButton("Impor 260 produk");
  expect(title("File produk")).toHaveFocus();
  expect(sentImports.map((sent) => sent.rows.length)).toEqual([250, 10]);
});

test("an import that stops goes on with the rows that have no answer", async () => {
  const { user, sentImports, loseNextImport } = await openWithFile(
    csv(...many(260)),
  );
  const start = await findButton("Impor 260 produk");
  failCall(2);
  await user.click(start);

  expect(
    await screen.findByText(
      "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText("250 dari 260 produk sudah masuk."),
  ).toBeInTheDocument();

  // These come in, and nobody hears of it.
  loseNextImport();
  await user.click(button("Lanjutkan impor"));
  expect(
    await screen.findByText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();
  await user.dblClick(button("Lanjutkan impor"));

  expect(await findDone()).toHaveTextContent("260 produk masuk.");
  expect(title("Hasil impor")).toHaveFocus();
  expect(sentImports.slice(2).map((sent) => sent.rows.length)).toEqual([
    250, 10, 10,
  ]);
  await show(user, "Baru (260)");
});

test("the list has what came in before the import stopped", async () => {
  const { user } = openProducts("/products");
  await screen.findByRole("link", { name: water.name });
  await user.click(screen.getByRole("link", { name: "Impor produk" }));
  await findButton("Pilih file");
  await pickFile(user, csv(...many(260)));
  const start = await findButton("Impor 260 produk");
  failCall(2, () => fail(409, "E-210006"));
  await user.click(start);
  await screen.findByText("250 dari 260 produk sudah masuk.");

  // The way back, and not the item of the sidebar.
  await user.click(
    within(screen.getByRole("main")).getByRole("link", { name: "Produk" }),
  );
  expect(
    await screen.findByRole("link", { name: "Barang 1" }),
  ).toBeInTheDocument();
});

test.each([
  ["E-210006", "Produk sedang diubah orang lain. Coba lagi."],
  [
    "E-180002",
    "Produk berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  ],
] as const)(
  "an import that is refused with %s says why",
  async (code, text) => {
    const { user } = await openWithFile(csv(...many(1)));
    const start = await findButton("Impor 1 produk");
    apiServer.use(http.post(importUrl, () => fail(409, code)));
    await user.click(start);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Impor belum selesai");
    expect(alert).toHaveTextContent(text);
  },
);

test("the page stays open while the rows come in", async () => {
  const { user, router } = await openWithFile(csv(...many(1)));
  const start = await findButton("Impor 1 produk");
  const { released, release } = hold();
  apiServer.use(http.post(importUrl, () => released));
  await user.click(start);

  expect(
    await screen.findByText(
      "Mengimpor 0 dari 1 produk. Jangan tutup halaman ini.",
    ),
  ).toBeInTheDocument();
  expect(button("Ganti file")).toBeDisabled();
  const back = screen.getAllByRole("link", { name: "Produk" })[0];
  await user.click(back);
  expect(router.state.location.pathname).toBe(url);

  release();
  await findDone();
  await user.click(back);
  await waitFor(() => expect(router.state.location.pathname).toBe("/products"));
});

test("a second file takes the place of the first one", async () => {
  const { user, sentImports } = openProducts(url);
  await findButton("Pilih file");
  const { released, release } = hold();
  apiServer.use(http.post(importUrl, () => released, { once: true }));
  await pickFile(user, csv("Gula;;;18500;;;;;", "Kopi;;;8000;;;;;"));
  await screen.findByText("Memeriksa 0 dari 2 baris");

  await pickFile(user, csv("Teh;;;5000;;;;tidak;"));
  await findButton("Impor 1 produk");
  release();
  await user.click(button("Impor 1 produk"));

  await findDone();
  expect(rows()).toEqual(["TehBaruBaris 2Rp 5.000"]);
  expect(sentImports.at(-1)?.rows.map(({ name }) => name)).toEqual(["Teh"]);
});

test("a file that cannot be read leaves nothing of the one before", async () => {
  const { user } = await openWithFile(csv(...many(1)));
  await findButton("Impor 1 produk");
  await pickFile(user, new File([], "kosong.csv"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "File ini tidak berisi produk. Pilih file lain.",
  );
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Impor/ })).toBeNull();
});

test("a file that opens slowly does not come back after the next one", async () => {
  const { user } = openProducts(url);
  await findButton("Pilih file");
  const { released, release } = hold();
  const slow = csv("Gula;;;18500;;;;tidak;");
  const bytes = await slow.arrayBuffer();
  slow.arrayBuffer = () => released.then(() => bytes);
  await pickFile(user, slow);
  await pickFile(user, csv("Teh;;;5000;;;;tidak;"));
  const start = await findButton("Impor 1 produk");
  release();
  await user.click(start);

  await findDone();
  expect(rows()).toEqual(["TehBaruBaris 2Rp 5.000"]);
});

test("a file can also be dropped on the card", async () => {
  openProducts(url);
  const target = await screen.findByText("Seret file ke sini");
  const dataTransfer = { types: ["Files"], files: [csv(...many(1))] };
  fireEvent.dragOver(target, { dataTransfer });
  fireEvent.drop(target, { dataTransfer });

  expect(await screen.findByText("produk.csv")).toBeInTheDocument();
  expect(await findButton("Impor 1 produk")).toBeInTheDocument();
});

const gone = Object.assign(csv(...many(1)), {
  arrayBuffer: () => Promise.reject(new Error("The file has moved.")),
});

test.each([
  [
    "an Excel file",
    new File(["PK\x03\x04"], "produk.xlsx"),
    "Ini file Excel. Simpan dulu sebagai CSV, lalu pilih file CSV-nya.",
  ],
  [
    "a file without rows",
    csv(),
    "File ini tidak berisi produk. Pilih file lain.",
  ],
  [
    "a file without names",
    new File(["Kode;Harga\r\nA1;5000"], "produk.csv"),
    "Kolom Nama tidak ada di baris pertama. Tambahkan nama kolomnya, lalu pilih file ini lagi.",
  ],
  [
    "a file of more than 5 MB",
    new File([new Uint8Array(5 * 1024 * 1024 + 1)], "produk.csv"),
    "File ini lebih dari 5 MB. Bagi jadi beberapa file.",
  ],
  [
    "a file that has moved",
    gone,
    "File ini tidak bisa dibuka. Pilih lagi filenya.",
  ],
])("%s says what to do", async (_name, file, text) => {
  const { user, sentImports } = await openWithFile(file);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("File tidak bisa dibaca");
  expect(alert).toHaveTextContent(text);
  expect(sentImports).toEqual([]);

  await pickFile(user, csv(...many(1)));
  await findButton("Impor 1 produk");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the columns that say nothing here are named", async () => {
  await openWithFile(
    new File(
      ["Nama,Merek,Harga,Harga Grosir\nGula,Gulaku,18500,17000"],
      "a.csv",
    ),
  );

  expect(
    await screen.findByText(
      "Kolom ini tidak dibaca: Merek, Harga Grosir. Kalau perlu, ganti nama kolomnya di file, lalu pilih file lagi.",
    ),
  ).toBeInTheDocument();
});

test("a role that sees no costs imports the rest of the file", async () => {
  const { user, sentImports } = await openWithFile(csv(...many(1)), {
    user: { permissions: without("costs.view") },
  });

  expect(
    await screen.findByText(
      "Harga modal di file ini tidak ikut diimpor, karena peranmu tidak bisa melihat modal.",
    ),
  ).toBeInTheDocument();
  await user.click(await findButton("Impor 1 produk"));
  await findDone();
  expect(sentImports.map((sent) => sent.rows[0].costAmount)).toEqual([
    undefined,
    undefined,
  ]);
});

test("the stock in the file becomes the first one of an outlet", async () => {
  const counts = keepStock([level(water, "48")]);
  const { user } = await openWithFile(
    csv(
      `${water.name};${water.barcode};;6500;;;50;;`,
      "Gula;;;18500;;;20;tidak;",
      "Kopi;;;8000;;;0;tidak;",
      "Tepung;;;12000;;kg;2,5;tidak;",
    ),
  );
  const start = await findButton("Impor 4 produk");
  expect(screen.queryByRole("region", { name: "Stok awal" })).toBeNull();
  await user.click(start);

  const card = await screen.findByRole("region", { name: "Stok awal" });
  expect(card).toHaveTextContent("File ini punya angka stok untuk 3 produk.");
  const record = within(card).getByRole("button", { name: "Catat stok" });
  expect(record).toHaveAccessibleDescription("Pilih outlet dulu.");
  await user.click(within(card).getByRole("button", { name: /Pilih outlet/ }));
  await user.click(await screen.findByRole("option", { name: kemang.name }));
  await user.click(
    await within(card).findByRole("button", { name: "Catat stok 2 produk" }),
  );
  expect(card).toHaveTextContent(
    "1 produk sudah punya catatan stok di outlet ini, jadi tidak diubah.",
  );
  const question = await screen.findByRole("alertdialog", {
    name: `Catat stok 2 produk di ${kemang.name}?`,
  });
  await user.click(
    within(question).getByRole("button", { name: "Catat stok" }),
  );

  expect(
    await within(card).findByText(`Stok awal sudah dicatat di ${kemang.name}.`),
  ).toBeInTheDocument();
  expect(title("Stok awal")).toHaveFocus();
  expect(
    within(card).getByRole("link", { name: "Lihat stok" }),
  ).toHaveAttribute("href", `/stock?outletId=${kemang.id}`);
  expect(counts).toMatchObject([
    { outletId: kemang.id, name: "Stok awal dari file" },
  ]);
  expect(quantities(counts[0])).toEqual(["20", "2.5"]);
});

test("a long list of stock goes in parts, and a second try sends the rest", async () => {
  const counts = keepStock();
  const { user } = await openWithFile(csv(...many(501, ";;;1500;;;3;tidak;")), {
    products: [],
    outlets: [kemang],
  });
  await user.click(await findButton("Impor 501 produk"));

  // A single outlet needs no choice.
  await user.click(await findButton("Catat stok 501 produk"));
  let calls = 0;
  apiServer.use(
    http.post("/api/outlets/:outletId/stock-counts", () => {
      calls += 1;
      return calls === 2 ? HttpResponse.error() : undefined;
    }),
  );
  const question = await screen.findByRole("alertdialog");
  const confirm = within(question).getByRole("button", { name: "Catat stok" });
  await user.click(confirm);
  expect(await within(question).findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  expect(
    await screen.findByRole("alertdialog", {
      name: `Catat stok 1 produk di ${kemang.name}?`,
    }),
  ).toBeInTheDocument();
  await user.click(confirm);

  expect(
    await screen.findByText(`Stok awal sudah dicatat di ${kemang.name}.`),
  ).toBeInTheDocument();
  expect(counts.map(({ name, lines }) => [name, lines.length])).toEqual([
    ["Stok awal dari file (1 dari 2)", 500],
    ["Stok awal dari file", 1],
  ]);
});

test("the stock can still be written down from a file that came in before", async () => {
  const counts = keepStock([level(bottledTea, "-3", { outlet: sudirman })]);
  const { user } = await openWithFile(
    csv(
      `${water.name};${water.barcode};;6000;;;12;;`,
      `${bottledTea.name};${bottledTea.barcode};;8000;;;24;;`,
    ),
    { outlets: [sudirman] },
  );
  expect(
    await screen.findByText("Tidak ada yang perlu diimpor"),
  ).toBeInTheDocument();

  // Nobody has counted what is below 0.
  await user.click(await findButton("Catat stok 2 produk"));
  await user.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Catat stok",
    }),
  );
  await waitFor(() => expect(counts.map(quantities)).toEqual([["12", "24"]]));

  await pickFile(user, csv(`${water.name};${water.barcode};;6000;;;50;;`));
  expect(
    await screen.findByText(
      "Semua produk di file ini sudah punya catatan stok di outlet ini. Kalau angkanya beda, pakai Koreksi stok atau Opname.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Catat stok/ })).toBeNull();
});

test("what somebody else counts in the meantime stays", async () => {
  keepStock();
  const { user } = await openWithFile(
    csv(
      `${water.name};${water.barcode};;6000;;;12;;`,
      `${bottledTea.name};${bottledTea.barcode};;8000;;;24;;`,
    ),
    { outlets: [kemang] },
  );
  await user.click(await findButton("Catat stok 2 produk"));
  const question = await screen.findByRole("alertdialog");
  const counts = keepStock([level(water, "7")]);
  await user.click(
    within(question).getByRole("button", { name: "Catat stok" }),
  );

  await screen.findByText(`Stok awal sudah dicatat di ${kemang.name}.`);
  expect(counts.map(quantities)).toEqual([["24"]]);
});

test("nothing is called recorded when somebody else has counted it all", async () => {
  keepStock();
  const { user } = await openWithFile(
    csv(`${water.name};${water.barcode};;6000;;;12;;`),
  );
  await user.click(await screen.findByRole("button", { name: /Pilih outlet/ }));
  await user.click(await screen.findByRole("option", { name: kemang.name }));
  await user.click(await findButton("Catat stok 1 produk"));
  const question = await screen.findByRole("alertdialog");
  const counts = keepStock([level(water, "7")]);
  await user.click(
    within(question).getByRole("button", { name: "Catat stok" }),
  );

  expect(
    await screen.findByText(
      /^Semua produk di file ini sudah punya catatan stok/,
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.queryByText(/^Stok awal sudah dicatat/)).toBeNull();
  expect(counts).toEqual([]);

  // Another outlet can still take it.
  await user.click(button(new RegExp(kemang.name)));
  await user.click(await screen.findByRole("option", { name: sudirman.name }));
  expect(await findButton("Catat stok 1 produk")).toBeInTheDocument();
});

test("stock that the outlet no longer takes says why", async () => {
  keepStock();
  const { user } = await openWithFile(
    csv(`${water.name};${water.barcode};;6000;;;12;;`),
    { outlets: [kemang] },
  );
  apiServer.use(
    http.post("/api/outlets/:outletId/stock-counts", () =>
      fail(409, "E-180004"),
    ),
  );
  await user.click(await findButton("Catat stok 1 produk"));
  const question = await screen.findByRole("alertdialog");
  await user.click(
    within(question).getByRole("button", { name: "Catat stok" }),
  );

  expect(await within(question).findByRole("alert")).toHaveTextContent(
    "Outlet ini sudah diarsipkan, jadi stoknya tidak bisa diubah.",
  );

  // The next question starts without it.
  await user.click(within(question).getByRole("button", { name: "Batal" }));
  await user.click(await findButton("Catat stok 1 produk"));
  expect(
    within(await screen.findByRole("alertdialog")).queryByRole("alert"),
  ).toBeNull();
});

test("stock that cannot be read can be asked for again", async () => {
  const { user } = openProducts(url, { outlets: [kemang] });
  apiServer.use(
    // Anything else would be asked for again without a click.
    http.get("/api/outlets/:outletId/stock-levels", () =>
      fail(400, "E-100005"),
    ),
  );
  await findButton("Pilih file");
  const file = csv(`${water.name};${water.barcode};;6000;;;12;;`);
  await pickFile(user, file);

  expect(await screen.findByText("Stok belum bisa dibuka")).toBeInTheDocument();
  keepStock();
  await user.click(button("Coba lagi"));

  expect(await findButton("Catat stok 1 produk")).toBeInTheDocument();
  expect(title("Stok awal")).toHaveFocus();
});

test("a role that may not write stock down learns who can", async () => {
  const { asked } = await openWithFile(
    csv(`${water.name};${water.barcode};;6000;;;12;;`),
    {
      user: { permissions: without("stock.manage") },
    },
  );

  expect(
    await screen.findByText(
      "File ini punya angka stok untuk 1 produk, tapi peranmu tidak bisa mencatat stok. Minta orang yang mengelola stok mencatatnya lewat Opname.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Catat stok/ })).toBeNull();
  expect(asked.filter((path) => path.includes("/stock-levels"))).toEqual([]);
});

test("a business without outlets has no place for the stock yet", async () => {
  await openWithFile(csv(`${water.name};${water.barcode};;6000;;;12;;`), {
    outlets: [],
  });

  expect(
    await screen.findByText(
      "Belum ada outlet. Tambah outlet dulu, lalu pilih file ini lagi untuk mencatat stoknya.",
    ),
  ).toBeInTheDocument();
});

test("in a business that does not pay no file can be chosen", async () => {
  const { user, sentImports } = openProducts(url, { isReadOnly: true });
  const choose = await findButton("Pilih file");
  expect(choose).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(choose);
  fireEvent.drop(screen.getByText("Seret file ke sini"), {
    dataTransfer: { types: ["Files"], files: [csv(...many(1))] },
  });

  expect(screen.getByText("Seret file ke sini")).toBeInTheDocument();
  expect(sentImports).toEqual([]);
});

test.each([
  [
    "a role that only reads",
    { user: { permissions: without("catalogue.manage") } },
  ],
  ["somebody of some outlets", { hasAllOutlets: false }],
])("%s does not get to the page", async (_name, options) => {
  openProducts(url, options);

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Impor produk",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Pilih file" })).toBeNull();
});
