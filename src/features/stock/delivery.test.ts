import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import * as v from "valibot";
import { milk } from "../../testing/stock.ts";
import {
  countUnfinished,
  type DeliveryLine,
  deliverySchema,
  describeUnitCost,
  newLine,
} from "./delivery.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

const line = (changes: Partial<DeliveryLine>): DeliveryLine => ({
  ...newLine(),
  ...changes,
});
const milkLine = line({
  item: { id: milk.id, name: milk.name, secondary: milk.unit },
  quantity: "12.000",
  total: 216_000,
});

/** What the API gets, or the problem of each field. */
function read(lines: DeliveryLine[], texts = { reference: "", note: "" }) {
  const checked = v.safeParse(deliverySchema(intl), {
    outletId: "kemang",
    ...texts,
    lines,
  });
  if (checked.success) return checked.output;
  return Object.fromEntries(
    checked.issues.map(
      (issue) => [v.getDotPath(issue) ?? "", issue.message] as const,
    ),
  );
}

test("works out the cost of one unit, and keeps the place of an empty line", () => {
  expect(
    read([line({}), milkLine], { reference: " INV/2026/12/0412 ", note: " " }),
  ).toEqual({
    outletId: "kemang",
    reference: "INV/2026/12/0412",
    note: null,
    lines: [null, { itemId: milk.id, quantity: "12000", unitCostAmount: "18" }],
  });
});

test("goods that cost nothing are a delivery too", () => {
  expect(read([{ ...milkLine, total: 0 }])).toMatchObject({
    lines: [{ unitCostAmount: "0" }],
  });
});

test("says at each field what is missing, and nothing about an empty line", () => {
  expect(
    read([
      line({}),
      line({ quantity: "1.5" }),
      { ...milkLine, quantity: "" },
      { ...milkLine, total: null },
    ]),
  ).toEqual({
    "lines.1.item": "Pilih item.",
    "lines.1.quantity": "Pakai koma untuk desimal, misalnya 1,5.",
    "lines.1.total": "Isi total harga. Tulis 0 kalau gratis.",
    "lines.2.quantity": "Isi jumlahnya.",
    "lines.3.total": "Isi total harga. Tulis 0 kalau gratis.",
  });
});

test("a name that is typed and not chosen is not an empty line", () => {
  expect(read([milkLine, line({ itemText: "sir" })])).toMatchObject({
    "lines.1.item": "Pilih item.",
  });
});

test("counts the lines that have something in them and lack the rest", () => {
  expect(
    countUnfinished(intl, [
      milkLine,
      line({}),
      line({ itemText: " " }),
      line({ itemText: "sir" }),
      { ...milkLine, quantity: "0" },
      { ...milkLine, total: null },
    ]),
  ).toBe(3);
});

test("a delivery has at least one line", () => {
  expect(read([line({}), line({ quantity: " " })])).toEqual({
    "lines.0.item": "Isi minimal satu barang.",
  });
});

test("refuses what the API cannot hold", () => {
  expect(
    read([{ ...milkLine, quantity: "0,001", total: 1_000_000 }], {
      reference: "9".repeat(101),
      note: "a".repeat(501),
    }),
  ).toEqual({
    reference: "Nomor terlalu panjang. Pakai maksimal 100 karakter.",
    note: "Catatan terlalu panjang. Pakai maksimal 500 karakter.",
    "lines.0.total":
      "Harga per satuan terlalu besar. Periksa jumlah dan totalnya.",
  });
});

test("shows the cost of one unit as soon as the line has all it takes", () => {
  expect(describeUnitCost(intl, milkLine)).toBe("Rp\u00a018 / ml");
  expect(describeUnitCost(intl, { ...milkLine, quantity: "" })).toBe(undefined);
  expect(describeUnitCost(intl, { ...milkLine, quantity: "0" })).toBe(
    undefined,
  );
  expect(describeUnitCost(intl, { ...milkLine, total: null })).toBe(undefined);
  expect(describeUnitCost(intl, { ...milkLine, item: null })).toBe(undefined);
});
