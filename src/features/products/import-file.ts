import type { ItemImportRow } from "../../lib/api/generated/model/index.valibot.ts";
import {
  barcodePattern,
  isService,
  longest as ofProduct,
  type SaleKind,
} from "./product-fields.ts";

const mostBytes = 5 * 1024 * 1024;
/** The most characters that the API takes. */
const longest = { ...ofProduct, category: 60 };

/** Why a row stays out. The API would refuse every row of its call for it. */
export type RowFault =
  /** The row has more cells than the first line, so they can be out of place. */
  | { reason: "noName" | "barcodeWrong" | "shifted" }
  | { reason: "barcodeAsNumber" | "priceUnread" | "costUnread"; cell: string }
  | { reason: "tooLong"; column: keyof typeof longest; most: number }
  /** An earlier line has the barcode, or the name when both have none. */
  | { reason: "repeated"; column: "barcode" | "name"; line: number }
  /** The API did refuse a call for it, against everything known here. */
  | { reason: "refused" };

/** What to look at in a row that comes in all the same. */
export type RowDoubt =
  | { reason: "priceLow" }
  /** Nobody can be sure of the cell, so the row comes in without it. */
  | {
      reason: "stockUnread" | "stockUnclear" | "taxUnread" | "kindUnread";
      cell: string;
    };

/** A product of the file. */
export type FileRow = {
  /** As a spreadsheet counts them. The names of the columns are line 1. */
  line: number;
  /** What the file leaves open is not there. */
  fields: ItemImportRow;
  /** How many there are, such as "12.5". Only for what has a stock. */
  stock?: string;
  /** Excel seems to have dropped the zero that the barcode starts with. */
  lacksZero?: boolean;
  fault?: RowFault;
  doubts: RowDoubt[];
};

export type ImportFile =
  | {
      rows: FileRow[];
      /** The names of those that say nothing here. */
      unreadColumns: string[];
      /** The file has costs, and the person may not see them. */
      leavesOutCosts: boolean;
    }
  | { problem: "tooLarge" | "unopened" | "workbook" | "empty" | "noNames" };

const columnNames = {
  name: ["nama", "nama produk", "nama barang", "produk", "name"],
  barcode: ["barcode", "kode barcode"],
  category: ["kategori", "category"],
  price: ["harga", "harga jual", "price"],
  cost: ["modal", "harga modal", "harga beli", "cost"],
  unit: ["satuan", "unit"],
  stock: ["stok", "stock"],
  tax: ["pbjt", "kena pbjt"],
  kind: ["jenis"],
};
type Column = keyof typeof columnNames;
const columns = Object.keys(columnNames) as Column[];
type Cells = Partial<Record<Column, string>>;

const kinds: Partial<Record<string, SaleKind>> = {
  barang: "goods",
  "harga diketik": "open_price",
  titipan: "pass_through",
  "tarik tunai": "cash_withdrawal",
};
const answers: Partial<Record<string, boolean>> = {
  ya: true,
  "1": true,
  true: true,
  tidak: false,
  "0": false,
  false: false,
};

// An .xlsx is a zip file, and an .xls starts with a mark of its own. The name of
// the file can say anything.
const workbookMarks = ["PK\x03\x04", "\xD0\xCF\x11\xE0"];

/** Opens a file that somebody chose, and reads it. */
export async function openImportFile(
  file: File,
  canViewCosts: boolean,
): Promise<ImportFile> {
  if (file.size > mostBytes) return { problem: "tooLarge" };
  try {
    return readImportFile(
      new Uint8Array(await file.arrayBuffer()),
      canViewCosts,
    );
  } catch {
    // It was moved, or changed on the disk after it was chosen.
    return { problem: "unopened" };
  }
}

/**
 * Reads a file of the desktop cashier or of a spreadsheet. The API refuses a
 * cost from a person who may not see costs, so the column then stays out.
 */
export function readImportFile(
  bytes: Uint8Array,
  canViewCosts: boolean,
): ImportFile {
  const mark = String.fromCharCode(...bytes.subarray(0, 4));
  if (workbookMarks.includes(mark)) return { problem: "workbook" };
  // Excel for Mac can end a line with \r alone.
  const text = decode(bytes).replaceAll(/\r\n?/g, "\n");
  if (text.trim() === "") return { problem: "empty" };
  const [head, ...records] = splitCells(text);
  const found: (Column | undefined)[] = [];
  for (const name of head) {
    const column = columns.find((each) =>
      columnNames[each].includes(name.trim().toLowerCase()),
    );
    // Of two that say the same, such as "Harga" and "Harga jual", the first one.
    found.push(found.includes(column) ? undefined : column);
  }
  if (!found.includes("name")) return { problem: "noNames" };
  const rows = records.flatMap((record, index): FileRow[] => {
    if (record.every((cell) => cell.trim() === "")) return [];
    const cells: Cells = {};
    record.forEach((cell, place) => {
      const column = found[place];
      if (column) cells[column] = cleanCell(cell);
    });
    // A ' in front keeps all the digits in Excel. Many tills write 0 for none.
    cells.barcode = cells.barcode?.replace(/^'+/, "").replace(/^0+$/, "");
    if (!canViewCosts) delete cells.cost;
    const row = toRow(index + 2, cells);
    // A name with a separator in it pushes every cell behind it one column on.
    const isShifted = record
      .slice(head.length)
      .some((cell) => cell.trim() !== "");
    return [isShifted ? { ...row, fault: { reason: "shifted" } } : row];
  });
  if (rows.length === 0) return { problem: "empty" };
  return {
    rows: withoutRepeats(rows),
    unreadColumns: head
      .map((name) => name.trim())
      .filter((name, place) => name !== "" && !found[place]),
    leavesOutCosts: !canViewCosts && found.includes("cost"),
  };
}

/** A spreadsheet writes UTF-8, two bytes for each sign, or the older alphabet of Windows. */
function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * A quoted cell may hold separators, line breaks and doubled quotes. A quote
 * that no other one answers at the end of its cell is a sign of the text, or
 * every row up to the next quote would be lost.
 */
function splitCells(text: string): string[][] {
  const [head] = text.split("\n", 1);
  const countOf = (sign: string) => head.split(sign).length;
  const separator = [";", "\t", ","].reduce((most, sign) =>
    countOf(sign) >= countOf(most) ? sign : most,
  );
  const cellPattern = new RegExp(
    ` *"([^"]*(?:""[^"]*)*)" *(?=[${separator}\n]|$)|[^${separator}\n]*`,
    "y",
  );
  const records: string[][] = [[]];
  for (let place = 0; place <= text.length; place += 1) {
    cellPattern.lastIndex = place;
    const [cell = "", quoted] = cellPattern.exec(text) ?? [];
    records.at(-1)?.push(quoted?.replaceAll('""', '"') ?? cell);
    place += cell.length;
    if (text[place] === "\n") records.push([]);
  }
  return records;
}

function cleanCell(cell: string): string {
  const text = cell
    // The API takes no line break in a text, and no blank at its ends.
    .replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ")
    .replaceAll(/^[\s\u200B]+|[\s\u200B]+$/g, "")
    // Some programs write a text as ="0123", so that Excel keeps its zero.
    .replace(/^="([^"]*)"$/, "$1")
    // A dash alone stands for nothing.
    .replace(/^[-\u2013\u2014]+$/, "");
  // The desktop puts a mark before a text that a spreadsheet would run. An
  // amount such as "-5" has none.
  return /^'+(?!-\d*$)[=+@-]/.test(text) ? text.slice(1) : text;
}

// Groups of three digits are thousands. Behind any other sign stands a fraction,
// as in "0,750" and "18500.000".
const amountPattern =
  /^([1-9]\d{0,2}(?:(?:\.\d{3})+|(?:,\d{3})+)|\d+)(?:[.,](\d+))?$/;

/**
 * An amount as a spreadsheet writes it, such as "18.500", "18,500.00" or
 * "Rp 18.500,-". Undefined for an empty cell, and null for any other text.
 */
function readAmount(cell = ""): number | null | undefined {
  const text = cell.replace(/^(?:rp|idr)\.?\s*/i, "").replace(/[.,]-?$/, "");
  // A spreadsheet can show 0 as "Rp -".
  if (text === "" || text === "-") return undefined;
  const [, whole, part = "0"] = amountPattern.exec(text) ?? [];
  if (!whole) return null;
  const amount = Number(`${whole.replaceAll(/\D/g, "")}.${part}`);
  // More than any shop sells for. It is a barcode in the wrong column.
  return amount < 1e12 ? amount : null;
}

function toDecimal(amount: number, decimals: number): string {
  return String(Number(amount.toFixed(decimals)));
}

/** In whole rupiah, or as `readAmount` answers. */
function readPrice(cell?: string): number | null | undefined {
  const price = readAmount(cell);
  if (!price) return price;
  // Excel in English takes the dot in 18.500 for a decimal sign, and keeps 18.5.
  const isCut = price < 1000 && !Number.isInteger(price);
  return isCut ? null : Math.round(price);
}

type Stock = Pick<FileRow, "stock"> & {
  /** The older till has counted it, even when the number is of no use. */
  isStocked?: true;
  doubt?: "stockUnread" | "stockUnclear";
};

function readStock(cell = ""): Stock {
  const isBelow = /^[-\u2212]/.test(cell);
  const count = readAmount(isBelow ? cell.slice(1) : cell);
  if (count === undefined) return {};
  // The API takes nine digits.
  if (count === null || count >= 1e9) return { doubt: "stockUnread" };
  // An older till sells on below 0, so that number says nothing about the shelf.
  if (isBelow) return { isStocked: true };
  // One and a quarter, or more than a thousand. No price has such a fraction.
  if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(cell)) {
    return { isStocked: true, doubt: "stockUnclear" };
  }
  return { isStocked: true, stock: toDecimal(count, 3) };
}

function toRow(line: number, cells: Cells): FileRow {
  const { name = "", barcode, category, unit } = cells;
  const price = readPrice(cells.price);
  const cost = readAmount(cells.cost);
  const kind = kinds[cells.kind?.toLowerCase() ?? ""];
  // PBJT is on no service, whatever the column says, and the API leaves out a
  // service that has a stock.
  const isForService = kind !== undefined && isService(kind);
  const isTaxed = isForService
    ? false
    : answers[cells.tax?.toLowerCase() ?? ""];
  const { stock, isStocked, doubt } = isForService
    ? {}
    : readStock(cells.stock);
  const doubts: RowDoubt[] = [];
  // The same Excel keeps 5 of 5.000.
  if (price && price < 100) doubts.push({ reason: "priceLow" });
  if (doubt) doubts.push({ reason: doubt, cell: cells.stock ?? "" });
  if (cells.tax && isTaxed === undefined) {
    doubts.push({ reason: "taxUnread", cell: cells.tax });
  }
  if (cells.kind && !kind) {
    doubts.push({ reason: "kindUnread", cell: cells.kind });
  }
  return {
    line,
    fields: {
      name,
      barcode: barcode || undefined,
      categoryName: category || undefined,
      price: price ?? undefined,
      // Many tills write 0 for a cost that nobody knows.
      costAmount: cost ? toDecimal(cost, 4) : undefined,
      unit: unit || undefined,
      isStocked,
      isTaxed,
      saleKind: kind,
    },
    stock,
    lacksZero: lacksZero(barcode) || undefined,
    fault: findFault(cells, price, cost),
    doubts,
  };
}

// Excel takes a barcode for a number, and writes it as "8,99E+12",
// "8.998.866.200.319" or "8998866200319,00".
const numberPattern =
  /^(?:[\d.,]+e\+\d+|[1-9]\d{0,2}(?:[.,]\d{3}){2,}(?:[.,]\d+)?|[1-9]\d{7,}[.,]0+)$/i;

function findFault(
  cells: Cells,
  price: number | null | undefined,
  cost: number | null = 0,
): RowFault | undefined {
  if (!cells.name) return { reason: "noName" };
  for (const column of ["name", "barcode", "category", "unit"] as const) {
    const most = longest[column];
    if ([...(cells[column] ?? "")].length > most) {
      return { reason: "tooLong", column, most };
    }
  }
  const { barcode = "" } = cells;
  if (numberPattern.test(barcode)) {
    return { reason: "barcodeAsNumber", cell: barcode };
  }
  if (!barcodePattern.test(barcode)) return { reason: "barcodeWrong" };
  if (price === null) return { reason: "priceUnread", cell: cells.price ?? "" };
  // The API takes nine digits.
  if (cost === null || cost >= 1e9) {
    return { reason: "costUnread", cell: cells.cost ?? "" };
  }
  return undefined;
}

/**
 * Excel drops the zero that a barcode starts with. The check digit tells when
 * one is missing: from an EAN-8 with seven digits left, or a UPC-A with eleven.
 */
function lacksZero(barcode = ""): boolean {
  if (!/^(?:\d{7}|\d{11})$/.test(barcode)) return false;
  // From the right the digits weigh 1 and 3 in turn. The zero weighs nothing.
  const sum = [...barcode]
    .toReversed()
    .reduce((all, digit, i) => all + Number(digit) * (i % 2 === 1 ? 3 : 1), 0);
  return sum % 10 === 0;
}

/** The API refuses a call that has a barcode, or a name without one, twice. */
function withoutRepeats(rows: FileRow[]): FileRow[] {
  const lines = new Map<string, number>();
  return rows.map((row) => {
    if (row.fault) return row;
    const { barcode, name } = row.fields;
    const column = barcode ? "barcode" : "name";
    const key = `${column} ${barcode ?? name.toLowerCase()}`;
    const line = lines.get(key);
    if (line !== undefined) {
      return { ...row, fault: { reason: "repeated", column, line } };
    }
    lines.set(key, row.line);
    return row;
  });
}
