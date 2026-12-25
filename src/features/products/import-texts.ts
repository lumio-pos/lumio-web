import { defineMessages, type IntlShape } from "react-intl";
import type { ErrorDetail } from "../../lib/api/generated/model/index.valibot.ts";
import type { FileRow, RowFault } from "./import-file.ts";
import type { ImportResult } from "./import-results.ts";

const messages = defineMessages({
  noName: {
    id: "products.import.reason.noName",
    defaultMessage: "Nama kosong. Isi kolom Nama.",
  },
  barcodeWrong: {
    id: "products.import.reason.barcodeWrong",
    defaultMessage:
      "Barcode hanya boleh huruf, angka, dan tanda baca, tanpa spasi.",
  },
  shifted: {
    id: "products.import.reason.shifted",
    defaultMessage:
      "Baris ini punya lebih banyak isi daripada kolom di baris pertama, jadi isinya bisa tertukar. Cek tanda koma, titik koma, dan kutip di baris ini.",
  },
  heldBack: {
    id: "products.import.reason.heldBack",
    defaultMessage:
      "Angka 0 di depan barcode ini sepertinya hilang. Perbaiki di file, atau centang pilihannya sebelum mengimpor.",
  },
  manyWithName: {
    id: "products.import.reason.manyWithName",
    defaultMessage:
      "Ada beberapa produk dengan nama ini di Lumio, jadi tidak jelas mana yang harus diubah. Ubah langsung di halaman Produk.",
  },
  noPrice: {
    id: "products.import.reason.noPrice",
    defaultMessage:
      "Harga jual kosong. Produk baru harus punya harga. Kalau harganya diketik kasir, isi 0, lalu tulis “harga diketik” di kolom Jenis.",
  },
  ingredientPrice: {
    id: "products.import.reason.ingredientPrice",
    defaultMessage:
      "Di Lumio ini bahan baku, jadi harga jualnya tidak bisa diisi dari file. Kalau mau dijual, pakai nama lain.",
  },
  serviceTaxed: {
    id: "products.import.reason.serviceTaxed",
    defaultMessage:
      "Titipan dan tarik tunai tidak kena PBJT. Isi kolom PBJT dengan “tidak”.",
  },
  serviceStocked: {
    id: "products.import.reason.serviceStocked",
    defaultMessage:
      "Stok produk ini dilacak, jadi tidak bisa jadi titipan atau tarik tunai. Matikan dulu Lacak stok di produknya.",
  },
  stockOfService: {
    id: "products.import.reason.stockOfService",
    defaultMessage:
      "Di Lumio ini titipan atau tarik tunai, jadi tidak punya stok. Kosongkan stoknya di file, atau isi kolom Jenis.",
  },
  serviceIngredient: {
    id: "products.import.reason.serviceIngredient",
    defaultMessage:
      "Di Lumio ini bahan baku, jadi tidak bisa jadi titipan atau tarik tunai. Pakai nama lain.",
  },
  categoryArchived: {
    id: "products.import.reason.categoryArchived",
    defaultMessage:
      "Kategori ini sudah diarsipkan. Aktifkan lagi di Produk › Kategori, atau isi kategori lain.",
  },
  refused: {
    id: "products.import.reason.refused",
    defaultMessage:
      "Baris ini tidak bisa diimpor. Tambahkan produknya langsung di halaman Produk.",
  },
  priceLow: {
    id: "products.import.doubt.priceLow",
    defaultMessage:
      "Harga jual di bawah Rp 100. Cek lagi angkanya, karena Excel bisa mengubah 5.000 jadi 5.",
  },
  belowCost: {
    id: "products.import.doubt.belowCost",
    defaultMessage: "Harga jual di bawah harga modal. Cek lagi angkanya.",
  },
  sameName: {
    id: "products.import.doubt.sameName",
    defaultMessage:
      "Nama ini sudah dipakai produk lain di Lumio. Kalau produknya sama, samakan barcodenya di file dan di Lumio, supaya tidak jadi dua produk.",
  },
  archived: {
    id: "products.import.doubt.archived",
    defaultMessage:
      "Barcode ini milik produk yang diarsipkan. Kalau produknya sama, aktifkan lagi dulu di halaman Produk, lalu pilih file ini lagi.",
  },
});
const cellMessages = defineMessages<
  Record<
    | "barcodeAsNumber"
    | "priceUnread"
    | "costUnread"
    | "stockUnread"
    | "stockUnclear"
    | "taxUnread"
    | "kindUnread",
    { cell: string }
  >
>({
  barcodeAsNumber: {
    id: "products.import.reason.barcodeAsNumber",
    defaultMessage:
      "Excel mengubah barcode ini jadi “{cell}”. Cara memperbaikinya ada di atas.",
  },
  priceUnread: {
    id: "products.import.reason.priceUnread",
    defaultMessage:
      "Harga jual “{cell}” tidak terbaca atau terlalu besar. Isi angkanya saja, misalnya 18500.",
  },
  costUnread: {
    id: "products.import.reason.costUnread",
    defaultMessage:
      "Harga modal “{cell}” tidak terbaca atau terlalu besar. Isi angkanya saja, misalnya 16500.",
  },
  stockUnread: {
    id: "products.import.doubt.stockUnread",
    defaultMessage: "Stok “{cell}” tidak terbaca, jadi tidak ikut dicatat.",
  },
  stockUnclear: {
    id: "products.import.doubt.stockUnclear",
    defaultMessage:
      "Stok “{cell}” bisa berarti ribuan atau pecahan, jadi tidak ikut dicatat. Tulis seperti 1250 atau 1,25.",
  },
  taxUnread: {
    id: "products.import.doubt.taxUnread",
    defaultMessage:
      "PBJT “{cell}” tidak dikenal, jadi tidak dipakai. Isi ya atau tidak.",
  },
  kindUnread: {
    id: "products.import.doubt.kindUnread",
    defaultMessage:
      "Jenis “{cell}” tidak dikenal, jadi tidak dipakai. Isi barang, harga diketik, titipan, atau tarik tunai.",
  },
});
const tooLongMessages = defineMessages<
  Record<"name" | "barcode" | "category" | "unit", { most: number }>
>({
  name: {
    id: "products.import.reason.nameTooLong",
    defaultMessage: "Nama lebih dari {most} karakter. Pendekkan namanya.",
  },
  barcode: {
    id: "products.import.reason.barcodeTooLong",
    defaultMessage: "Barcode lebih dari {most} karakter. Periksa isinya.",
  },
  category: {
    id: "products.import.reason.categoryTooLong",
    defaultMessage: "Kategori lebih dari {most} karakter. Pendekkan namanya.",
  },
  unit: {
    id: "products.import.reason.unitTooLong",
    defaultMessage: "Satuan lebih dari {most} karakter. Pendekkan namanya.",
  },
});
const repeatedMessages = defineMessages<
  Record<"barcode" | "name", { line: number }>
>({
  barcode: {
    id: "products.import.reason.barcodeRepeated",
    defaultMessage:
      "Barcode ini sudah ada di baris {line}. Hapus salah satu, atau perbaiki barcodenya.",
  },
  name: {
    id: "products.import.reason.nameRepeated",
    defaultMessage:
      "Nama ini sudah ada di baris {line}. Hapus salah satu, bedakan namanya, atau isi kolom Barcode.",
  },
});

/** Why a row stays out, or what to look at before it comes in. */
export function describeResult(
  intl: IntlShape,
  { row, status, outcome, isShort, doubts }: ImportResult,
): string[] {
  if (row.fault) return [describeFault(intl, row.fault)];
  if (outcome?.error) return [describeRefusal(intl, outcome.error, row)];
  if (isShort && status === "skipped") {
    return [intl.formatMessage(messages.heldBack)];
  }
  return doubts.map((doubt) =>
    "cell" in doubt
      ? intl.formatMessage(cellMessages[doubt.reason], doubt)
      : intl.formatMessage(messages[doubt.reason]),
  );
}

function describeFault(intl: IntlShape, fault: RowFault): string {
  switch (fault.reason) {
    case "tooLong":
      return intl.formatMessage(tooLongMessages[fault.column], fault);
    case "repeated":
      return intl.formatMessage(repeatedMessages[fault.column], fault);
    case "barcodeAsNumber":
    case "priceUnread":
    case "costUnread":
      return intl.formatMessage(cellMessages[fault.reason], fault);
    default:
      return intl.formatMessage(messages[fault.reason]);
  }
}

function describeRefusal(
  intl: IntlShape,
  { field }: ErrorDetail,
  { fields: { price, isStocked } }: FileRow,
): string {
  const refusals: Partial<Record<string, keyof typeof messages>> = {
    name: "manyWithName",
    // An ingredient that has no price answers with the same field.
    price: price === undefined ? "noPrice" : "ingredientPrice",
    isTaxed: "serviceTaxed",
    // Either the file or Lumio has the stock, and the other one the service.
    isStocked: isStocked ? "stockOfService" : "serviceStocked",
    isIngredient: "serviceIngredient",
    categoryName: "categoryArchived",
  };
  return intl.formatMessage(messages[refusals[field] ?? "refused"]);
}
