import { expect, test } from "vitest";
import * as v from "valibot";
import {
  RefundCreate,
  type Sale,
} from "../../../lib/api/generated/model/index.valibot.ts";
import {
  coffee,
  croissant,
  refund,
  sale,
  saleLine,
  serviceLines,
  topUp,
} from "../../../testing/transactions.ts";
import {
  includedTax,
  nextRefundId,
  quantityLeft,
  refundableAmount,
  refundAmount,
  refundLines,
} from "./refund-rules.ts";

test.each([
  { name: "all units", total: 54_000, sold: 2, now: 2, amount: 54_000 },
  { name: "one of two", total: 54_000, sold: 2, now: 1, amount: 27_000 },
  { name: "one of three", total: 10_000, sold: 3, now: 1, amount: 3_333 },
  { name: "two of three", total: 10_000, sold: 3, now: 2, amount: 6_667 },
  { name: "half a rupiah", total: 5, sold: 2, now: 1, amount: 3 },
  { name: "a free line", total: 0, sold: 2, now: 1, amount: 0 },
  { name: "a line below zero", total: -5_000, sold: 1, now: 1, amount: 0 },
  {
    name: "more digits than a number keeps",
    total: 6_487_291_729_886,
    sold: 1_471,
    now: 1_458,
    amount: 6_429_960_123_843,
  },
])("pays back $name", ({ total, sold, now, amount }) => {
  expect(refundAmount(saleLine(1, "Teh", sold, total), now)).toBe(amount);
});

test.each([
  { total: 10_000, sold: 3, parts: [3_333, 3_334, 3_333] },
  { total: 5, sold: 2, parts: [3, 2] },
  { total: 1, sold: 3, parts: [0, 1, 0] },
])(
  "pays $total for $sold units one by one and never more than that",
  ({ total, sold, parts }) => {
    let line = saleLine(1, "Teh", sold, total);
    const paid = parts.map(() => {
      const amount = refundAmount(line, 1);
      line = {
        ...line,
        refundedQuantity: line.refundedQuantity + 1,
        refundedAmount: line.refundedAmount + amount,
      };
      return amount;
    });

    expect(paid).toEqual(parts);
    expect(line.refundedAmount).toBe(total);
    expect(quantityLeft(line)).toBe(0);
  },
);

test("an earlier refund in part counts", () => {
  const line = { ...coffee, refundedQuantity: 1, refundedAmount: 27_000 };

  expect(quantityLeft(line)).toBe(1);
  expect(refundAmount(line, 1)).toBe(27_000);
  expect(refundableAmount(sale({ lines: [line, croissant] }))).toBe(55_000);
});

test("a line that a till sent without units has nothing to pay back", () => {
  const line = { ...coffee, quantity: 0 };

  expect(quantityLeft(line)).toBe(0);
  expect(refundableAmount(sale({ lines: [line, croissant] }))).toBe(28_000);
});

test("the tax is a part of the amount when the prices hold it", () => {
  const receipt = sale();

  expect(includedTax(receipt, [{ line: coffee, amount: 54_000 }])).toBe(4_909);
  // Rounded once, or the two would be 7.454.
  expect(
    includedTax(receipt, [
      { line: coffee, amount: 54_000 },
      { line: croissant, amount: 28_000 },
    ]),
  ).toBe(7_455);
});

test("the tax is the share of the line when it was added on top", () => {
  const line = { ...coffee, totalAmount: 59_400 };
  const receipt = sale({ lines: [line], isTaxInclusive: false });

  expect(includedTax(receipt, [{ line, amount: 59_400 }])).toBe(5_400);
  expect(includedTax(receipt, [{ line, amount: 29_700 }])).toBe(2_700);
});

test("a line without a tax and a free line hold none", () => {
  const untaxed = { ...coffee, taxRatePercent: null };
  const free = { ...croissant, netAmount: 0, totalAmount: 0 };
  const lines = [
    { line: untaxed, amount: 54_000 },
    { line: free, amount: 0 },
  ];

  expect(includedTax(sale(), lines)).toBe(0);
  expect(includedTax(sale({ isTaxInclusive: false }), lines)).toBe(0);
});

test("the same refund of the same receipt keeps its id", () => {
  const receipt = sale();
  const id = nextRefundId(receipt);
  const other = sale({ id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b0471" });
  const refunded = sale({ refunds: [refund([])] });

  expect(nextRefundId(sale())).toBe(id);
  expect(nextRefundId(other)).not.toBe(id);
  expect(nextRefundId(refunded)).not.toBe(id);
  expect(v.is(RefundCreate.pipe[0].entries.id, id)).toBe(true);
});

test("a service is its amount and the fee directly after it", () => {
  const [amount, fee] = topUp;
  const parts = (lines: Sale["lines"]) =>
    refundLines(sale({ lines }), {}).map(({ part }) => part);

  expect(parts([coffee, amount, fee, croissant])).toEqual([
    "goods",
    "amount",
    "fee",
    "goods",
  ]);
  expect(parts([amount, fee, amount, fee])).toEqual([
    "amount",
    "fee",
    "amount",
    "fee",
  ]);
  // Not the line before the first one.
  expect(parts([fee, amount])).toEqual(["goods", "amount"]);
  expect(parts([amount, coffee])).toEqual(["amount", "goods"]);
});

test.each([
  { saleKind: "pass_through", left: 1, refusal: null },
  { saleKind: "cash_withdrawal", left: 0, refusal: "cashWithdrawal" },
  { saleKind: "goods", left: 0, refusal: "unknownService" },
  { saleKind: undefined, left: 0, refusal: "unknownService" },
] as const)(
  "both lines of a service sold as $saleKind have $left to pay back here",
  ({ saleKind, left, refusal }) => {
    const [amount, fee] = serviceLines(1, "Layanan", 100_000, 5_000);
    const receipt = sale({ lines: [amount, fee, croissant] });

    expect(refundLines(receipt, { [amount.itemId]: saleKind })).toEqual([
      { line: amount, part: "amount", left, refusal },
      { line: fee, part: "fee", left, refusal },
      { line: croissant, part: "goods", left: 1, refusal: null },
    ]);
  },
);

test("a line that is paid back already is not one for the till", () => {
  const [amount, fee] = topUp;
  const paid = { ...amount, refundedQuantity: 1, refundedAmount: 100_000 };

  expect(refundLines(sale({ lines: [paid, fee] }), {})).toMatchObject([
    { left: 0, refusal: null },
    { left: 0, refusal: "unknownService" },
  ]);
});
