import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { addDays, businessDateAt } from "./business-date.ts";

// The zone of the browser must not count.
beforeEach(() => {
  vi.stubEnv("TZ", "America/New_York");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

test.each([
  ["Asia/Jakarta", "00:00", "2026-12-20T17:00:00.000Z"],
  ["Asia/Jakarta", "04:00", "2026-12-20T21:00:00.000Z"],
  ["Asia/Makassar", "00:00", "2026-12-20T16:00:00.000Z"],
  ["Asia/Makassar", "05:30", "2026-12-20T21:30:00.000Z"],
  ["Asia/Jayapura", "00:00", "2026-12-20T15:00:00.000Z"],
  ["Asia/Jayapura", "23:59", "2026-12-21T14:59:00.000Z"],
] as const)(
  "in %s with the cut-off %s, 21 December starts at %s",
  (timeZone, businessDayCutoff, start) => {
    const outlet = { timeZone, businessDayCutoff };
    const startMs = Date.parse(start);

    expect(businessDateAt(new Date(startMs - 1), outlet)).toBe("2026-12-20");
    expect(businessDateAt(new Date(startMs), outlet)).toBe("2026-12-21");
  },
);

test("at one instant outlets can be on different dates", () => {
  // 02:30 in Jakarta, 03:30 in Makassar and 04:30 in Jayapura.
  const now = new Date("2026-12-20T19:30:00.000Z");
  const zones = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"] as const;

  const dates = zones.map((timeZone) =>
    businessDateAt(now, { timeZone, businessDayCutoff: "04:00" }),
  );

  expect(dates).toEqual(["2026-12-20", "2026-12-20", "2026-12-21"]);
});

test.each([
  ["2026-12-20", 0, "2026-12-20"],
  ["2026-12-20", -7, "2026-12-13"],
  ["2026-12-31", 1, "2027-01-01"],
  ["2027-03-01", -1, "2027-02-28"],
  ["2028-02-28", 1, "2028-02-29"],
  // The clocks change in the zone of this browser.
  ["2026-03-07", 2, "2026-03-09"],
  ["2026-11-02", -2, "2026-10-31"],
])("%s and %i days is %s", (date, days, result) => {
  expect(addDays(date, days)).toBe(result);
});
