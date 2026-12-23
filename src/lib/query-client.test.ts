import { MutationObserver } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { ApiError } from "./api/request.ts";
import { createQueryClient } from "./query-client.ts";

test.each([
  { name: "a 401", error: new ApiError(401), calls: 1 },
  { name: "a 429", error: new ApiError(429), calls: 1 },
  { name: "a 503", error: new ApiError(503), calls: 3 },
  { name: "no answer", error: new ApiError(null), calls: 3 },
])(
  "a query that fails with $name runs $calls time(s)",
  async ({ error, calls }) => {
    const queryFn = vi.fn(() => Promise.reject(error));

    await expect(
      createQueryClient().fetchQuery({
        queryKey: ["test"],
        queryFn,
        retryDelay: 0,
      }),
    ).rejects.toBe(error);

    expect(queryFn).toHaveBeenCalledTimes(calls);
  },
);

test("a mutation never runs again after a failure", async () => {
  const error = new ApiError(503);
  const mutationFn = vi.fn(() => Promise.reject(error));
  const mutation = new MutationObserver(createQueryClient(), {
    mutationFn,
    retryDelay: 0,
  });

  await expect(mutation.mutate()).rejects.toBe(error);

  expect(mutationFn).toHaveBeenCalledTimes(1);
});
