import { expect, test } from "vitest";
import { type FileRow, readImportFile } from "./import-file.ts";

const encode = (text: string) => new TextEncoder().encode(text);

function readRows(text: string): FileRow[] {
  const file = readImportFile(encode(text), true);
  if ("problem" in file) throw new Error(`The file is ${file.problem}.`);
  return file.rows;
}

/** The only row of a file with these cells, by the names of their columns. */
function readRow(cells: Record<string, string>): FileRow {
  const all = { Nama: "Gula", ...cells };
  const [row] = readRows(
    `${Object.keys(all).join(";")}\n${Object.values(all).join(";")}`,
  );
  return row;
}

test("a file of the desktop is read with all that it says", () => {
  const rows = readRows(
    [
      "\uFEFFNama;Barcode;Kategori;Harga jual;Harga modal;Satuan;Stok;PBJT;Jenis",
      '"Gula ""Manis""; 1 kg";8991002101234;Sembako;18500;16500;pcs;12;tidak;barang',
      "Es teh;;Minuman;5000;;gelas;;ya;barang",
      "Jasa cetak;;;0;;pcs;;ya;harga diketik",
      "Token PLN;;;2000;;pcs;;tidak;titipan",
      "Ambil tunai;;;5000;;pcs;;tidak;tarik tunai",
      "",
    ].join("\r\n"),
  );

  expect(rows).toEqual([
    {
      line: 2,
      fields: {
        name: 'Gula "Manis"; 1 kg',
        barcode: "8991002101234",
        categoryName: "Sembako",
        price: 18_500,
        costAmount: "16500",
        unit: "pcs",
        isStocked: true,
        isTaxed: false,
        saleKind: "goods",
      },
      stock: "12",
      doubts: [],
    },
    {
      line: 3,
      fields: {
        name: "Es teh",
        categoryName: "Minuman",
        price: 5_000,
        unit: "gelas",
        isTaxed: true,
        saleKind: "goods",
      },
      doubts: [],
    },
    {
      line: 4,
      fields: {
        name: "Jasa cetak",
        price: 0,
        unit: "pcs",
        isTaxed: true,
        saleKind: "open_price",
      },
      doubts: [],
    },
    {
      line: 5,
      fields: {
        name: "Token PLN",
        price: 2_000,
        unit: "pcs",
        isTaxed: false,
        saleKind: "pass_through",
      },
      doubts: [],
    },
    {
      line: 6,
      fields: {
        name: "Ambil tunai",
        price: 5_000,
        unit: "pcs",
        isTaxed: false,
        saleKind: "cash_withdrawal",
      },
      doubts: [],
    },
  ]);
});

test.each([
  ["a semicolon", "Nama;Harga jual\nGula, 1 kg;18500"],
  ["a tab", "Nama\tHarga jual\nGula, 1 kg\t18500"],
  ["a comma", 'Nama,Harga jual\n"Gula, 1 kg",18500'],
])("the columns stand apart with %s", (_, text) => {
  expect(readRows(text)[0].fields).toMatchObject({
    name: "Gula, 1 kg",
    price: 18_500,
  });
});

test.each([
  ["UTF-8", encode("nama;harga\nNescafé “3in1”;1500")],
  [
    "two bytes for each sign",
    new Uint8Array([
      0xff,
      0xfe,
      ...[..."nama;harga\nNescafé “3in1”;1500"].flatMap((sign) => {
        const code = sign.charCodeAt(0);
        return [code % 256, Math.floor(code / 256)];
      }),
    ]),
  ],
  [
    "the older alphabet of Windows",
    new Uint8Array(
      [..."nama;harga\nNescafé “3in1”;1500"].map(
        (sign) => ({ "“": 0x93, "”": 0x94 })[sign] ?? sign.charCodeAt(0),
      ),
    ),
  ],
])("a file in %s keeps its letters", (_, bytes) => {
  expect(readImportFile(bytes, true)).toMatchObject({
    rows: [{ fields: { name: "Nescafé “3in1”", price: 1_500 } }],
  });
});

test.each([
  ["Nama Produk", "Harga"],
  ["nama barang", "HARGA JUAL"],
  [" Produk ", "price"],
])("the columns may be called %s and %s", (name, price) => {
  const [row] = readRows(`Rak;${name};${price}\nA1;Gula;18500`);

  expect(row.fields).toMatchObject({ name: "Gula", price: 18_500 });
});

test("the columns that say nothing here are named", () => {
  const file = readImportFile(
    encode("Rak;Nama;Harga;;Harga jual; Supplier \nA1;Gula;18500;x;17000;Budi"),
    true,
  );

  // The first of two columns with the same meaning counts.
  expect(file).toMatchObject({
    rows: [{ fields: { name: "Gula", price: 18_500 } }],
    unreadColumns: ["Rak", "Harga jual", "Supplier"],
  });
});

test("costs stay out for a person who may not see them", () => {
  const text = "Nama;Harga;Harga modal\nGula;18500;16500\nTeh;5000;mahal";

  expect(readImportFile(encode(text), false)).toEqual({
    rows: [
      { line: 2, fields: { name: "Gula", price: 18_500 }, doubts: [] },
      { line: 3, fields: { name: "Teh", price: 5_000 }, doubts: [] },
    ],
    unreadColumns: [],
    leavesOutCosts: true,
  });
  expect(readImportFile(encode(text), true)).toMatchObject({
    leavesOutCosts: false,
  });
});

test("the lines are counted as a spreadsheet counts them", () => {
  const rows = readRows("Nama;Harga\nGula;1\n\n;\nTeh;1\n");

  expect(rows.map(({ line, fields }) => [line, fields.name])).toEqual([
    [2, "Gula"],
    [5, "Teh"],
  ]);
});

test.each(["\r", "\r\n", "\n"])("a line can end with %j", (end) => {
  const rows = readRows(["Nama;Harga", "Gula;18500", "Teh;5000"].join(end));

  expect(rows.map(({ line, fields }) => [line, fields.name])).toEqual([
    [2, "Gula"],
    [3, "Teh"],
  ]);
});

test("a quote that has no other one at the end of its cell is a sign of the text", () => {
  const rows = readRows(
    [
      "Nama;Kategori;Harga",
      'Pipa 2";B;2000',
      'Gula;"A1;1000',
      '"Kopi" Arab;C;3000',
      '"Susu ""UHT""" ; "D" ;4000',
      'Roti;"E;5000',
    ].join("\n"),
  );

  expect(
    rows.map(({ fields: { name, categoryName, price } }) => [
      name,
      categoryName,
      price,
    ]),
  ).toEqual([
    ['Pipa 2"', "B", 2_000],
    ["Gula", '"A1', 1_000],
    ['"Kopi" Arab', "C", 3_000],
    ['Susu "UHT"', "D", 4_000],
    ["Roti", '"E', 5_000],
  ]);
});

test("a row with more cells than the first line stays out", () => {
  const rows = readRows(
    ["Nama,Barcode,Harga", "Kopi,Susu,8991,18500", "Teh,8992,5000,, "].join(
      "\n",
    ),
  );

  expect(rows.map(({ fault }) => fault)).toEqual([
    { reason: "shifted" },
    undefined,
  ]);
});

test("a line break in a cell becomes a blank", () => {
  const [row] = readRows(
    'Nama;Kategori\n"Gula\r\npasir";" \u200BSembako\u2028\u00A0"',
  );

  expect(row.fields).toMatchObject({
    name: "Gula pasir",
    categoryName: "Sembako",
  });
});

test.each([
  ["'=1+1", "=1+1"],
  ["'+62", "+62"],
  ["'-5%", "-5%"],
  ["-5", "-5"],
  ["'@kopi", "@kopi"],
  ["''=kutip", "'=kutip"],
  ["'biasa", "'biasa"],
  ["Es '-'", "Es '-'"],
])("the name %s is read as %s", (cell, name) => {
  expect(readRow({ Nama: cell }).fields.name).toBe(name);
});

test.each([
  ["18500", 18_500],
  ["18.500", 18_500],
  ["18,500", 18_500],
  ["18500.00", 18_500],
  ["18,500.00", 18_500],
  ["18.500,00", 18_500],
  ["Rp 18.500", 18_500],
  ["Rp 18.500,-", 18_500],
  ["Rp.18.500,-", 18_500],
  ["Rp. 5000", 5_000],
  ["Rp5.000", 5_000],
  ["1.250.000", 1_250_000],
  ["18500.000", 18_500],
  ["1.250,5", 1_251],
  ["0", 0],
])("the price %s is %d rupiah", (cell, price) => {
  const row = readRow({ Harga: cell });

  expect(row.fields.price).toBe(price);
  expect(row.fault).toBeUndefined();
});

test.each([
  "5rb",
  "18.500/kg",
  "-4",
  "25.12.2026",
  "8886008101053999",
  // Excel in English makes these of 18.500 and 999.500.
  "18.5",
  "999,5",
])("the price %s is not guessed", (cell) => {
  const row = readRow({ Harga: cell });

  expect(row.fields.price).toBeUndefined();
  expect(row.fault).toEqual({ reason: "priceUnread", cell });
});

test.each([
  ["5", [{ reason: "priceLow" }]],
  ["99", [{ reason: "priceLow" }]],
  ["100", []],
  ["0", []],
])("the price %s has the doubts %j", (cell, doubts) => {
  const row = readRow({ Harga: cell });

  expect(row.fields.price).toBe(Number(cell));
  expect(row.doubts).toEqual(doubts);
});

test.each(["", "-", "Rp", "Rp -"])("the price %j says nothing", (cell) => {
  const row = readRow({ Harga: cell });

  expect(row.fields.price).toBeUndefined();
  expect(row.fault).toBeUndefined();
});

test.each([
  ["16500", "16500"],
  ["1.234,5678", "1234.5678"],
  ["2.800,00", "2800"],
  ["0", undefined],
  ["", undefined],
])("the cost %j is %j", (cell, costAmount) => {
  const row = readRow({ "Harga modal": cell });

  expect(row.fields.costAmount).toBe(costAmount);
  expect(row.fault).toBeUndefined();
});

test.each(["kira-kira 5000", "1.000.000.000"])(
  "the cost %s is not guessed",
  (cell) => {
    expect(readRow({ Modal: cell }).fault).toEqual({
      reason: "costUnread",
      cell,
    });
  },
);

test.each([
  ["12", "12"],
  ["0", "0"],
  ["12,5", "12.5"],
  ["0,750", "0.75"],
  ["1250.000", "1250"],
  ["1.250,5", "1250.5"],
  ["1.250.000", "1250000"],
])("a stock of %s is counted as %s", (cell, stock) => {
  const row = readRow({ Stok: cell });

  expect(row.stock).toBe(stock);
  expect(row.fields.isStocked).toBe(true);
  expect(row.doubts).toEqual([]);
});

test.each([
  ["", undefined, []],
  // It was sold on below 0, so the older till did count it.
  ["-4", true, []],
  ["\u22121.200", true, []],
  // One and a quarter, or more than a thousand.
  ["1.250", true, [{ reason: "stockUnclear", cell: "1.250" }]],
  ["12,000", true, [{ reason: "stockUnclear", cell: "12,000" }]],
  ["12 pcs", undefined, [{ reason: "stockUnread", cell: "12 pcs" }]],
  ["-habis", undefined, [{ reason: "stockUnread", cell: "-habis" }]],
  [
    "8886008101053",
    undefined,
    [{ reason: "stockUnread", cell: "8886008101053" }],
  ],
])("a stock of %j is no count", (cell, isStocked, doubts) => {
  const row = readRow({ Stok: cell });

  expect(row.stock).toBeUndefined();
  expect(row.fields.isStocked).toBe(isStocked);
  expect(row.fault).toBeUndefined();
  expect(row.doubts).toEqual(doubts);
});

test("a service has no stock and no PBJT", () => {
  const row = readRow({ Stok: "ada", PBJT: "mungkin", Jenis: "Titipan" });

  expect(row.stock).toBeUndefined();
  expect(row.doubts).toEqual([]);
  expect(row.fields).toEqual({
    name: "Gula",
    isTaxed: false,
    saleKind: "pass_through",
  });
});

test.each([
  ["Ya", true],
  ["1", true],
  ["TIDAK", false],
  ["0", false],
  ["", undefined],
])("the answer %j to PBJT is %j", (cell, isTaxed) => {
  const row = readRow({ PBJT: cell });

  expect(row.fields.isTaxed).toBe(isTaxed);
  expect(row.doubts).toEqual([]);
});

test("an answer or a kind that nobody knows is a doubt", () => {
  const row = readRow({ PBJT: "Y", Jenis: "tariktunai" });

  expect(row.fields).toEqual({ name: "Gula" });
  expect(row.fault).toBeUndefined();
  expect(row.doubts).toEqual([
    { reason: "taxUnread", cell: "Y" },
    { reason: "kindUnread", cell: "tariktunai" },
  ]);
});

test.each([
  ["'8991002101234", "8991002101234"],
  ['="0123456789012"', "0123456789012"],
  ['"=""0123456789012"""', "0123456789012"],
  ["-", undefined],
  ["\u2014", undefined],
  ["0", undefined],
  ["'0", undefined],
])("the barcode %s is read as %s", (cell, barcode) => {
  const row = readRow({ Barcode: cell });

  expect(row.fields.barcode).toBe(barcode);
  expect(row.fault).toBeUndefined();
});

test("a dash alone says nothing", () => {
  const row = readRow({ Kategori: "-", Satuan: "--", Stok: "-", Modal: "-" });

  expect(row.fields).toEqual({ name: "Gula" });
  expect(row.doubts).toEqual([]);
  expect(readRow({ Nama: "-" }).fault).toEqual({ reason: "noName" });
});

test.each([
  [{ Nama: "", Barcode: "8991" }, { reason: "noName" }],
  [{ Nama: "a".repeat(121) }, { reason: "tooLong", column: "name", most: 120 }],
  [
    { Barcode: "1".repeat(65) },
    { reason: "tooLong", column: "barcode", most: 64 },
  ],
  [
    { Kategori: "b".repeat(61) },
    { reason: "tooLong", column: "category", most: 60 },
  ],
  [{ Satuan: "c".repeat(17) }, { reason: "tooLong", column: "unit", most: 16 }],
  [{ Barcode: "8991 0021" }, { reason: "barcodeWrong" }],
  [{ Barcode: "kopi–01" }, { reason: "barcodeWrong" }],
])("the row %j stays out", (cells, fault) => {
  expect(readRow(cells).fault).toEqual(fault);
});

test.each([
  "8,99E+12",
  "8.99100210E+12",
  "8.998.866.200.319",
  "8,998,866,200,319.00",
  "8998866200319,00",
])("the barcode %s was a number for a spreadsheet", (cell) => {
  expect(readRow({ Barcode: cell }).fault).toEqual({
    reason: "barcodeAsNumber",
    cell,
  });
});

test.each<Record<string, string>>([
  { Nama: "🍩".repeat(120) },
  { Barcode: "1".repeat(64) },
  { Barcode: "36000291453" },
  { Barcode: "8886008101053" },
  { Barcode: "ABC1234" },
  { Barcode: "E-12" },
  { Barcode: "12.5" },
  { Barcode: "01.0023" },
])("the row %j comes in", (cells) => {
  const row = readRow(cells);

  expect(row.fault).toBeUndefined();
  expect(row.lacksZero).toBeUndefined();
});

// UPC-A 036000291452 and EAN-8 01234565.
test.each(["36000291452", "1234565"])(
  "the barcode %s seems to lack its zero",
  (barcode) => {
    const row = readRow({ Barcode: barcode });

    expect(row.fault).toBeUndefined();
    expect(row.lacksZero).toBe(true);
  },
);

test("a row that repeats an earlier one says which", () => {
  const rows = readRows(
    [
      "Nama;Barcode;Harga",
      "Telur;111;2500",
      "Telur;;28000",
      "TELUR;;55000",
      "Telur ayam;111;2600",
      "Telur;222;2700",
    ].join("\n"),
  );

  expect(rows.map(({ line, fault }) => [line, fault])).toEqual([
    [2, undefined],
    [3, undefined],
    [4, { reason: "repeated", column: "name", line: 3 }],
    [5, { reason: "repeated", column: "barcode", line: 2 }],
    [6, undefined],
  ]);
});

test("a row that stays out does not hold back the next one", () => {
  const rows = readRows("Nama;Barcode;Harga\nTeh;111;5rb\nTeh;111;5000");

  expect(rows.map(({ fault }) => fault)).toEqual([
    { reason: "priceUnread", cell: "5rb" },
    undefined,
  ]);
});

test.each([
  ["empty", new Uint8Array()],
  ["empty", encode("Nama;Harga jual\n")],
  ["empty", encode("Nama;Harga jual\n;\n")],
  ["noNames", encode("Kode;Harga jual\nA1;18500")],
  ["workbook", new Uint8Array([0x50, 0x4b, 0x03, 0x04])],
  ["workbook", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])],
])("a file can be %s", (problem, bytes) => {
  expect(readImportFile(bytes, true)).toEqual({ problem });
});
