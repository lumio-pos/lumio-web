import type {
  ItemImportRowOutcome,
  StockCountCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { FileRow, RowDoubt } from "./import-file.ts";
import type { ProductImport, ProductsBefore } from "./use-product-import.ts";

/** What to look at before the import. The row comes in all the same. */
type Doubt = RowDoubt | { reason: "belowCost" | "sameName" | "archived" };

/** What becomes of a row of the file. */
export type ImportResult = {
  row: FileRow;
  status: ItemImportRowOutcome["status"];
  /** What the API says about the row. Undefined when the row has a fault. */
  outcome: ItemImportRowOutcome | undefined;
  /** New, with a barcode that seems to lack its zero, held back or not. */
  isShort: boolean;
  doubts: Doubt[];
};

export function toResults({
  rows,
  takesShortBarcodes,
  outcomes,
  productsBefore,
}: ProductImport): ImportResult[] {
  return rows.map((row) => {
    // A row can get its fault in the import, after the check has let it pass.
    const outcome = row.fault ? undefined : outcomes.get(row.line);
    // A product that has the barcode in Lumio already shows that it is right.
    const isShort = Boolean(row.lacksZero) && outcome?.status === "created";
    const isHeldBack = isShort && !takesShortBarcodes;
    const status = !outcome || isHeldBack ? "skipped" : outcome.status;
    const doubts =
      outcome && status !== "skipped"
        ? [...findDoubts(row, outcome, productsBefore), ...row.doubts]
        : [];
    return { row, status, outcome, isShort, doubts };
  });
}

function findDoubts(
  { fields: { name, barcode } }: FileRow,
  { status, isBelowCost }: ItemImportRowOutcome,
  before: ProductsBefore | undefined,
): Doubt[] {
  const doubts: Doubt[] = [];
  if (isBelowCost) doubts.push({ reason: "belowCost" });
  if (status === "created" && before) {
    if (before.activeNames.has(name.toLowerCase())) {
      doubts.push({ reason: "sameName" });
    }
    if (barcode && before.archivedBarcodes.has(barcode)) {
      doubts.push({ reason: "archived" });
    }
  }
  return doubts;
}

export function countStatus(
  results: ImportResult[],
  status: ImportResult["status"],
): number {
  return results.filter((result) => result.status === status).length;
}

/** Those that an import does something for. */
export function newOrChanged(results: ImportResult[]): ImportResult[] {
  return results.filter(
    ({ status }) => status === "created" || status === "updated",
  );
}

/** A new product is taxed unless somebody says otherwise. */
export function lacksTax({ status, row }: ImportResult): boolean {
  return status === "created" && row.fields.isTaxed === undefined;
}

/** What an import sends. `isTaxed` is for the new products that lack it. */
export function toSentRows(
  results: ImportResult[],
  isTaxed: boolean,
): FileRow[] {
  return newOrChanged(results).map((result) => {
    const { row } = result;
    return lacksTax(result)
      ? { ...row, fields: { ...row.fields, isTaxed } }
      : row;
  });
}

/**
 * The stock in the file of the products that are in Lumio by now. A product
 * has none until somebody counts it, so a 0 is nothing to write down.
 */
export function toStockLines(
  results: ImportResult[],
): StockCountCreate["lines"] {
  return results.flatMap(({ row: { stock = "0" }, status, outcome }) =>
    stock !== "0" && status !== "skipped" && outcome?.itemId
      ? [{ itemId: outcome.itemId, countedQuantity: stock }]
      : [],
  );
}
