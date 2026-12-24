import { expect, test } from "vitest";
import { readAllPages } from "./all-pages.ts";

/** A list of numbers that counts from 1, and the pages that were read of it. */
function numbers(total: number) {
  const asked: { page: number; pageSize: number }[] = [];
  const readPage = (params: { page: number; pageSize: number }) => {
    asked.push(params);
    const { page, pageSize } = params;
    const start = (page - 1) * pageSize;
    const length = Math.max(0, Math.min(pageSize, total - start));
    const result = Array.from({ length }, (_, index) => start + index + 1);
    return Promise.resolve({ result, meta: { total } });
  };
  return { readPage, asked };
}

test.each([
  { total: 0, pages: 1 },
  { total: 200, pages: 1 },
  { total: 201, pages: 2 },
  { total: 1000, pages: 5 },
])("reads a list of $total rows in $pages pages", async ({ total, pages }) => {
  const { readPage, asked } = numbers(total);

  const { rows, isComplete } = await readAllPages(readPage);

  expect(rows).toHaveLength(total);
  expect(new Set(rows).size).toBe(total);
  expect(isComplete).toBe(true);
  expect(asked).toEqual(
    Array.from({ length: pages }, (_, index) => ({
      page: index + 1,
      pageSize: 200,
    })),
  );
});

test("stops after five pages and says that the list goes on", async () => {
  const { readPage, asked } = numbers(1001);

  const { rows, isComplete } = await readAllPages(readPage);

  expect(rows).toHaveLength(1000);
  expect(isComplete).toBe(false);
  expect(asked).toHaveLength(5);
});

test("does not read on when only the whole list is of use", async () => {
  const tooLong = numbers(1001);
  const justFits = numbers(1000);

  expect(
    (await readAllPages(tooLong.readPage, { needsAll: true })).isComplete,
  ).toBe(false);
  expect(tooLong.asked).toHaveLength(1);
  expect(
    (await readAllPages(justFits.readPage, { needsAll: true })).isComplete,
  ).toBe(true);
  expect(justFits.asked).toHaveLength(5);
});

test("reads as many pages as the caller allows", async () => {
  const tooLong = numbers(401);
  const justFits = numbers(400);
  const options = { needsAll: true, maxPages: 2 };

  expect((await readAllPages(tooLong.readPage, options)).isComplete).toBe(
    false,
  );
  expect(tooLong.asked).toHaveLength(1);
  expect((await readAllPages(justFits.readPage, options)).rows).toHaveLength(
    400,
  );
});
