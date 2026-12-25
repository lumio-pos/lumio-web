import { expect, test } from "vitest";
import { itemSales } from "../../testing/home.ts";
import { bintaro, kemang } from "../../testing/outlets.ts";
import { sumByProduct, sumPassThroughByDay } from "./item-sales.ts";

const on = (businessDate: string) => ({ businessDate, itemId: "coffee" });

test("adds up a product over its outlets and dates", () => {
  const products = sumByProduct([
    itemSales(bintaro, "Es Kopi", 2, 40_000, {
      ...on("2026-12-18"),
      discountAmount: 1_000,
    }),
    itemSales(kemang, "Es Kopi", 3, 60_000, {
      ...on("2026-12-18"),
      discountAmount: 2_000,
    }),
    itemSales(kemang, "Es Kopi", 5, 100_000, on("2026-12-19")),
  ]);

  expect(products).toEqual([
    {
      itemId: "coffee",
      name: "Es Kopi",
      quantity: 10,
      itemsAmount: 200_000,
      discountAmount: 3_000,
      passThroughAmount: 0,
    },
  ]);
});

test("a line that a sale pushed on to the next page counts once, as it is now", () => {
  const [coffee] = sumByProduct([
    itemSales(kemang, "Es Kopi", 5, 100_000, on("2026-12-20")),
    itemSales(kemang, "Es Kopi", 6, 120_000, on("2026-12-20")),
  ]);

  expect(coffee).toMatchObject({ quantity: 6, itemsAmount: 120_000 });
});

test("a renamed product has the last name that is not empty", () => {
  const [coffee] = sumByProduct([
    itemSales(kemang, "Es Kopi", 1, 20_000, on("2026-12-18")),
    itemSales(kemang, "Es Kopi Aren", 1, 20_000, on("2026-12-19")),
    itemSales(kemang, " ", 1, 20_000, on("2026-12-20")),
  ]);

  expect(coffee.name).toBe("Es Kopi Aren");
});

test("the highest sales come first, and equal ones by name", () => {
  const products = sumByProduct([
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
    // Pushed on to the next page by a sale during the read.
    topUp(bintaro, "2026-12-19", 70_000, "Tarik tunai"),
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
  expect(
    sumByProduct(rows).map(({ name, passThroughAmount }) => [
      name,
      passThroughAmount,
    ]),
  ).toEqual([
    ["Es Kopi", 0],
    ["Isi saldo", 130_000],
    ["Tarik tunai", 70_000],
  ]);
});
