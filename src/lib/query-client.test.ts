import {
  MutationObserver,
  onlineManager,
  QueryObserver,
} from "@tanstack/react-query";
import { expect, onTestFinished, test, vi } from "vitest";
import { ApiError, ApiTimeoutError } from "./api/request.ts";
import { createQueryClient } from "./query-client.ts";

test.each([
  { name: "a 401", error: new ApiError(401), calls: 1 },
  { name: "a 429", error: new ApiError(429), calls: 1 },
  { name: "a 503", error: new ApiError(503), calls: 3 },
  { name: "a lost connection", error: new ApiError(null), calls: 3 },
  { name: "a timeout", error: new ApiTimeoutError(), calls: 1 },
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

test("offline, a mutation fails at once and is not sent later", async () => {
  onTestFinished(() => onlineManager.setOnline(true));
  const client = createQueryClient();
  client.mount();
  onTestFinished(() => client.unmount());
  onlineManager.setOnline(false);
  const error = new ApiError(null);
  const mutationFn = vi.fn(() => Promise.reject(error));

  await expect(
    new MutationObserver(client, { mutationFn }).mutate(),
  ).rejects.toBe(error);
  onlineManager.setOnline(true);
  await client.resumePausedMutations();

  expect(mutationFn).toHaveBeenCalledTimes(1);
});

test("offline, a query fails and runs again when the connection is back", async () => {
  onTestFinished(() => onlineManager.setOnline(true));
  const client = createQueryClient();
  client.mount();
  onTestFinished(() => client.unmount());
  onlineManager.setOnline(false);
  const queryFn = vi
    .fn(() => Promise.resolve("answer"))
    .mockRejectedValueOnce(new ApiTimeoutError());
  const observer = new QueryObserver(client, { queryKey: ["test"], queryFn });
  onTestFinished(observer.subscribe(() => {}));

  await vi.waitFor(() =>
    expect(observer.getCurrentResult().isError).toBe(true),
  );
  onlineManager.setOnline(true);

  await vi.waitFor(() =>
    expect(observer.getCurrentResult().data).toBe("answer"),
  );
});
