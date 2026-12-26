import { expect, test } from "vitest";
import { itemSales } from "../../testing/home.ts";
import { bintaro, kemang } from "../../testing/outlets.ts";
import {
  dropRepeated,
  rankProducts,
  sumPassThroughByDay,
} from "./item-sales.ts";

test("a line that a sale pushed on to the next page counts once, as it is now", () => {
  const lines = dropRepeated(
    [
      itemSales(kemang, "Es Kopi", 5, 100_000),
      itemSales(kemang, "Es Kopi", 6, 120_000),
      itemSales(bintaro, "Es Kopi", 1, 20_000),
    ],
    ({ outletId }) => outletId,
  );

  expect(lines.map(({ quantity }) => quantity)).toEqual([6, 1]);
});

test("the highest sales come first, and equal ones by name", () => {
  const products = rankProducts([
    itemSales(kemang, "Teh", 1, 10_000),
    itemSales(kemang, "Salah catat", -1, -5_000),
    itemSales(kemang, "Air", 1, 10_000),
    itemSales(kemang, "Kopi", 1, 30_000),
  ]);

  expect(products.map(({ name }) => name)).toEqual([
    "Kopi",
    "Air",
    "Teh",
    "Salah catat",
  ]);
});

test("the money of a service adds up over its outlets, apart for each day", () => {
  const topUp = (
    outlet: { id: string },
    businessDate: string,
    passThroughAmount: number,
    name = "Isi saldo",
  ) =>
    itemSales(outlet, name, 1, 2_000, {
      businessDate,
      itemId: name,
      passThroughAmount,
    });
  const rows = [
    topUp(bintaro, "2026-12-18", 100_000),
    topUp(kemang, "2026-12-18", 50_000),
    topUp(bintaro, "2026-12-19", -20_000),
    topUp(bintaro, "2026-12-19", 70_000, "Tarik tunai"),
    itemSales(bintaro, "Es Kopi", 5, 100_000),
  ];

  expect(
    sumPassThroughByDay(rows).map(({ date, name, amount }) => [
      date,
      name,
      amount,
    ]),
  ).toEqual([
    ["2026-12-19", "Tarik tunai", 70_000],
    ["2026-12-19", "Isi saldo", -20_000],
    ["2026-12-18", "Isi saldo", 150_000],
  ]);
});
