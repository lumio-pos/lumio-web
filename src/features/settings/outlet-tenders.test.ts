import { expect, test } from "vitest";
import { sudirman } from "../../testing/outlets.ts";
import {
  bcaCard,
  bcaQris,
  bcaTransfer,
  cash,
  shopQris,
} from "../../testing/tenders.ts";
import {
  isReordered,
  moved,
  toId,
  toSelection,
  withLaterOnes,
} from "./outlet-tenders.ts";

const list = (letters: string) => [...letters];

test.each([
  // seen, own, saved now, result
  ["abc", "cab", "abc", "cab", "nothing happened meanwhile"],
  ["abc", "cab", "abcd", "cabd", "somebody added one"],
  ["abc", "ab", "abc", "ab", "the own removal stays"],
  ["abc", "abcd", "abdc", "abcd", "both added the same"],
  ["abc", "cab", "ab", "cab", "somebody took one out: the own list counts"],
])("%s changed to %s over %s gives %s: %s", (seen, ids, saved, result) => {
  const draft = { seen: list(seen), ids: list(ids) };
  expect(withLaterOnes(draft, list(saved))).toEqual(list(result));
});

test.each([
  ["abc", "acb", true],
  ["abc", "abcd", false],
  ["abc", "ac", false],
  ["abc", "ca", true],
])("%s to %s is another order: %s", (before, after, isOther) => {
  expect(isReordered(list(before), list(after))).toBe(isOther);
});

test("a row goes one place up or down", () => {
  expect(moved(list("abc"), 1, -1)).toEqual(list("bac"));
  expect(moved(list("abc"), 1, 1)).toEqual(list("acb"));
});

const offCard = { ...bcaCard, isActive: false };

test("a method that is off is in no outlet, whatever an older answer says", () => {
  const selection = toSelection(
    [bcaQris, bcaCard, cash],
    [cash, offCard, bcaQris, bcaTransfer],
    undefined,
  );

  expect(selection).toEqual({
    savedIds: [bcaQris.id, cash.id],
    accepted: [bcaQris, cash],
    others: [bcaTransfer],
    dropped: [],
  });
});

test("a draft keeps its order, and tells which of its methods are off", () => {
  const saved = [cash, bcaQris, shopQris];
  const draft = {
    outlet: sudirman,
    seen: [cash, bcaCard, bcaQris].map(toId),
    ids: [bcaQris, cash, bcaCard].map(toId),
  };

  expect(
    toSelection(saved, [cash, offCard, bcaQris, shopQris, bcaTransfer], draft),
  ).toEqual({
    savedIds: saved.map(toId),
    accepted: [bcaQris, cash, shopQris],
    others: [bcaTransfer],
    dropped: [offCard],
  });
});
