import { MutationObserver } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { createQueryClient } from "./query-client.ts";

function httpError(status: number) {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

test.each([
  { name: "a 401", error: httpError(401), calls: 1 },
  { name: "a 429", error: httpError(429), calls: 1 },
  { name: "a 503", error: httpError(503), calls: 3 },
  {
    name: "a network error",
    error: new TypeError("Failed to fetch"),
    calls: 3,
  },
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
  const error = httpError(503);
  const mutationFn = vi.fn(() => Promise.reject(error));
  const mutation = new MutationObserver(createQueryClient(), {
    mutationFn,
    retryDelay: 0,
  });

  await expect(mutation.mutate()).rejects.toBe(error);

  expect(mutationFn).toHaveBeenCalledTimes(1);
});
