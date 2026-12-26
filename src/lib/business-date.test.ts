import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  addDays,
  businessDateAt,
  businessDayChangeAt,
  dateAt,
  startOfDate,
  todayRange,
} from "./business-date.ts";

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
  { todays: ["2026-12-20"], from: "2026-12-20", to: "2026-12-20" },
  {
    todays: ["2027-01-01", "2026-12-31", "2027-01-01"],
    from: "2026-12-31",
    to: "2027-01-01",
  },
])("today is from $from to $to at $todays", ({ todays, from, to }) => {
  const outlets = todays.map((today) => ({ today }));

  expect(todayRange(outlets)).toEqual({ from, to });
});

const day = (
  timeZone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura",
  businessDayCutoff: string,
) => ({ timeZone, businessDayCutoff });
const wib = (cutoff: string) => day("Asia/Jakarta", cutoff);
const wita = (cutoff: string) => day("Asia/Makassar", cutoff);

test.each([
  {
    name: "a later cut-off",
    now: "2026-12-20T14:32+07:00",
    inForce: wib("00:00"),
    changed: wib("03:00"),
    start: "2026-12-21T03:00+07:00",
  },
  {
    // At 00:00 on the 21st the 20th still runs, until 03:00.
    name: "an earlier cut-off",
    now: "2026-12-20T14:32+07:00",
    inForce: wib("03:00"),
    changed: wib("00:00"),
    start: "2026-12-22T00:00+07:00",
  },
  {
    name: "a change before the day has started",
    now: "2026-12-20T01:00+07:00",
    inForce: wib("02:00"),
    changed: wib("04:00"),
    start: "2026-12-20T04:00+07:00",
  },
  {
    name: "a change at the very start of a day",
    now: "2026-12-20T02:00+07:00",
    inForce: wib("02:00"),
    changed: wib("04:00"),
    start: "2026-12-21T04:00+07:00",
  },
  {
    // In Makassar midnight is over when it comes to Jakarta.
    name: "a zone further east",
    now: "2026-12-20T14:32+07:00",
    inForce: wib("00:00"),
    changed: wita("00:00"),
    start: "2026-12-22T00:00+08:00",
  },
  {
    name: "a zone further west",
    now: "2026-12-20T15:32+08:00",
    inForce: wita("00:00"),
    changed: wib("00:00"),
    start: "2026-12-21T00:00+07:00",
  },
  {
    // 02:00 in Makassar is 01:00 in Jakarta.
    name: "zone and cut-off that start the day at the same instant",
    now: "2026-12-20T14:32+07:00",
    inForce: wib("01:00"),
    changed: wita("02:00"),
    start: "2026-12-21T02:00+08:00",
  },
])("$name counts from $start", ({ now, inForce, changed, start }) => {
  expect(businessDayChangeAt(new Date(now), inForce, changed)).toEqual(
    new Date(start),
  );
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

test.each([
  ["Asia/Jakarta", "2026-12-20", "2026-12-19T17:00:00.000Z"],
  ["Asia/Makassar", "2026-12-20", "2026-12-19T16:00:00.000Z"],
  ["Asia/Jayapura", "2027-01-01", "2026-12-31T15:00:00.000Z"],
  // The one of the browser, in winter and in summer.
  ["America/New_York", "2026-12-20", "2026-12-20T05:00:00.000Z"],
  ["America/New_York", "2026-07-20", "2026-07-20T04:00:00.000Z"],
])("in %s the date %s starts at %s", (timeZone, date, start) => {
  const startMs = Date.parse(start);

  expect(startOfDate(date, timeZone).toISOString()).toBe(start);
  expect(dateAt(new Date(startMs), timeZone)).toBe(date);
  expect(dateAt(new Date(startMs - 1), timeZone)).toBe(addDays(date, -1));
});
