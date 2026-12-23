import { QueryObserver } from "@tanstack/react-query";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { Shift } from "../../lib/api/generated/model/index.valibot.ts";
import { createQueryClient } from "../../lib/query-client.ts";
import { apiServer, ok } from "../../testing/api-server.ts";
import { session } from "../../testing/session.ts";
import { openShiftsQuery } from "./open-shifts.ts";

const openShift = (id: string, outletId: string): Shift => ({
  id,
  outletId,
  deviceId: "till",
  deviceName: "Kasir A",
  status: "open",
  businessDate: "2026-12-20",
  openedAt: "2026-12-20T01:00:00.000Z",
  openReceivedAt: "2026-12-20T01:00:01.000Z",
  openedBy: { id: "budi", name: "Budi Santoso" },
  openingFloat: 500_000,
  expectedCash: 500_000,
  closedAt: null,
  closeReceivedAt: null,
  closedBy: null,
  closeSource: null,
  countedCash: null,
  cashDifference: null,
  flags: [],
});

/** What the page gets for three open shifts, and the requests it took. */
async function readOpenShifts(meta: { hasMore: boolean; nextCursor?: string }) {
  const asked: unknown[] = [];
  apiServer.use(
    http.get("/api/shifts", ({ request }) => {
      asked.push(Object.fromEntries(new URL(request.url).searchParams));
      const shifts = [
        openShift("1", "Kemang"),
        openShift("2", "Bintaro"),
        openShift("3", "Kemang"),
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
