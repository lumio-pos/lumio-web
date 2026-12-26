import {
  MutationObserver,
  onlineManager,
  type QueryClient,
  type QueryKey,
  QueryObserver,
} from "@tanstack/react-query";
import { expect, onTestFinished, test, vi } from "vitest";
import {
  getGetSessionQueryKey,
  getGetStaffQueryKey,
  getListOutletsQueryKey,
} from "./api/generated/endpoints.ts";
import { ApiError, ApiTimeoutError, type ErrorCode } from "./api/request.ts";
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

/** Reads as a page does that is open, and counts how often. */
async function read(client: QueryClient, queryKey: QueryKey) {
  const queryFn = vi.fn(() => Promise.resolve("answer"));
  const observer = new QueryObserver(client, {
    queryKey,
    queryFn,
    staleTime: Infinity,
  });
  onTestFinished(observer.subscribe(() => {}));
  await vi.waitFor(() =>
    expect(observer.getCurrentResult().data).toBe("answer"),
  );
  return queryFn;
}

const refusal = (code: ErrorCode) =>
  new ApiError(403, [{ code, field: "_root", message: "Refused." }]);

test.each([
  { name: "a read-only business", error: refusal("E-100010"), session: 2 },
  { name: "an old token", error: refusal("E-110007"), session: 2 },
  { name: "a missing permission", error: refusal("E-110011"), session: 2 },
  { name: "a role above the own", error: refusal("E-130005"), session: 2 },
  {
    name: "an outlet of others",
    error: refusal("E-180002"),
    session: 2,
    outlets: 2,
    staff: 2,
  },
  { name: "a wrong field", error: refusal("E-100005"), session: 1 },
  { name: "a lost connection", error: new ApiError(null), session: 1 },
])(
  "after a write that failed for $name the session was read $session time(s)",
  async ({ error, session, outlets = 1, staff = 1 }) => {
    const client = createQueryClient();
    const readSession = await read(client, getGetSessionQueryKey());
    const readOutlets = await read(client, getListOutletsQueryKey());
    const readStaff = await read(client, getGetStaffQueryKey("rina"));
    const write = new MutationObserver(client, {
      mutationFn: () => Promise.reject(error),
    });

    await expect(write.mutate()).rejects.toBe(error);

    expect(readSession).toHaveBeenCalledTimes(session);
    expect(readOutlets).toHaveBeenCalledTimes(outlets);
    expect(readStaff).toHaveBeenCalledTimes(staff);
  },
);

test("a refused write does not wait for the session", async () => {
  const client = createQueryClient();
  const readSession = await read(client, getGetSessionQueryKey());
  readSession.mockReturnValue(new Promise(() => {}));
  const error = refusal("E-110011");
  const write = new MutationObserver(client, {
    mutationFn: () => Promise.reject(error),
  });

  await expect(write.mutate()).rejects.toBe(error);

  expect(client.isFetching()).toBe(1);
});

test("after a write a page reads again when it shows, but not while it is open", async () => {
  const client = createQueryClient();
  const readOpenPage = await read(client, ["products"]);
  const readOtherPage = vi.fn(() => Promise.resolve("answer"));
  const otherPage = {
    queryKey: ["stock"],
    queryFn: readOtherPage,
    staleTime: Infinity,
  };
  await client.fetchQuery(otherPage);

  await new MutationObserver(client, {
    mutationFn: () => Promise.resolve("saved"),
  }).mutate();

  expect(readOtherPage).toHaveBeenCalledOnce();
  onTestFinished(new QueryObserver(client, otherPage).subscribe(() => {}));
  await vi.waitFor(() => expect(readOtherPage).toHaveBeenCalledTimes(2));
  expect(readOpenPage).toHaveBeenCalledOnce();
});

test.each([
  { name: "whose answer got lost", error: new ApiError(null), reads: 2 },
  { name: "that was refused", error: refusal("E-100005"), reads: 1 },
])(
  "after a write $name another page was read $reads time(s)",
  async ({ error, reads }) => {
    const client = createQueryClient();
    const readOtherPage = vi.fn(() => Promise.resolve("answer"));
    const otherPage = {
      queryKey: ["stock"],
      queryFn: readOtherPage,
      staleTime: Infinity,
    };
    await client.fetchQuery(otherPage);
    const write = new MutationObserver(client, {
      mutationFn: () => Promise.reject(error),
    });

    await expect(write.mutate()).rejects.toBe(error);
    onTestFinished(new QueryObserver(client, otherPage).subscribe(() => {}));
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));

    expect(readOtherPage).toHaveBeenCalledTimes(reads);
  },
);

const failingRead = (client: QueryClient, name: string, code: ErrorCode) =>
  client.fetchQuery({
    queryKey: [name],
    queryFn: () => Promise.reject(refusal(code)),
  });

test("reads that the role may not make any more read the session once", async () => {
  const client = createQueryClient();
  const readSession = await read(client, getGetSessionQueryKey());

  await Promise.allSettled([
    failingRead(client, "outlets", "E-110011"),
    failingRead(client, "staff", "E-110011"),
  ]);
  await vi.waitFor(() => expect(client.isFetching()).toBe(0));

  expect(readSession).toHaveBeenCalledTimes(2);
});

test("a read that is refused for something else leaves the session alone", async () => {
  const client = createQueryClient();
  const readSession = await read(client, getGetSessionQueryKey());

  await expect(failingRead(client, "outlets", "E-180002")).rejects.toThrow();

  expect(readSession).toHaveBeenCalledOnce();
});
