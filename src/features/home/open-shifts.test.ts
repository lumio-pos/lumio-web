import { QueryObserver } from "@tanstack/react-query";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { createQueryClient } from "../../lib/query-client.ts";
import { apiServer, ok } from "../../testing/api-server.ts";
import { session } from "../../testing/session.ts";
import { openShift } from "../../testing/shifts.ts";
import { openShiftsQuery } from "./open-shifts.ts";

/** What the page gets for three open shifts, and the requests it took. */
async function readOpenShifts(meta: { hasMore: boolean; nextCursor?: string }) {
  const asked: unknown[] = [];
  apiServer.use(
    http.get("/api/shifts", ({ request }) => {
      asked.push(Object.fromEntries(new URL(request.url).searchParams));
      const shifts = [
        openShift({ id: "Kemang" }, { id: "1" }),
        openShift({ id: "Bintaro" }, { id: "2" }),
        openShift({ id: "Kemang" }, { id: "3" }),
      ];
      return ok(shifts, meta);
    }),
  );
  const observer = new QueryObserver(
    createQueryClient(),
    openShiftsQuery(session()),
  );
  onTestFinished(observer.subscribe(() => {}));
  await vi.waitFor(() =>
    expect(observer.getCurrentResult().isSuccess).toBe(true),
  );
  return { openShifts: observer.getCurrentResult().data, asked };
}

test("counts the open shifts of each outlet", async () => {
  const { openShifts, asked } = await readOpenShifts({ hasMore: false });

  expect(openShifts).toEqual(
    new Map([
      ["Kemang", 2],
      ["Bintaro", 1],
    ]),
  );
  expect(asked).toEqual([{ status: "open", limit: "200" }]);
});

test("gives no count when one page does not hold every open shift", async () => {
  const { openShifts, asked } = await readOpenShifts({
    hasMore: true,
    nextCursor: "1797674400000000~3",
  });

  expect(openShifts).toBeUndefined();
  expect(asked).toHaveLength(1);
});
