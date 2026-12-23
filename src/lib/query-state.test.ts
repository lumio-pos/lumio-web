import { keepPreviousData, QueryObserver } from "@tanstack/react-query";
import { expect, onTestFinished, test, vi } from "vitest";
import { ApiError } from "./api/request.ts";
import { createQueryClient } from "./query-client.ts";
import { hasFailed } from "./query-state.ts";

test("a list that keeps the rows of before stays failed while it asks again", async () => {
  const readPage = (page: number) => ({
    queryKey: ["list", page],
    queryFn: () =>
      page === 1 ? Promise.resolve(["row"]) : Promise.reject(new ApiError(403)),
    placeholderData: keepPreviousData,
  });
  const list = new QueryObserver<string[]>(createQueryClient(), readPage(1));
  onTestFinished(list.subscribe(() => {}));
  await vi.waitFor(() => expect(list.getCurrentResult().data).toEqual(["row"]));

  // The next page. Its rows are still to come.
  list.setOptions(readPage(2));
  expect(list.getCurrentResult().isPlaceholderData).toBe(true);
  expect(hasFailed(list.getCurrentResult())).toBe(false);
  await vi.waitFor(() => expect(hasFailed(list.getCurrentResult())).toBe(true));

  const answer = list.refetch();
  expect(list.getCurrentResult().isFetching).toBe(true);
  expect(hasFailed(list.getCurrentResult())).toBe(true);
  await answer;
  expect(hasFailed(list.getCurrentResult())).toBe(true);
});
