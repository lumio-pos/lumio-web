import { expect, test } from "vitest";
import { bintaro, denpasar, kemang, outlet } from "../../testing/outlets.ts";
import { datesAt, outletsInView, toRange } from "./report-view.ts";

const sunday = { from: "2026-12-20", to: "2026-12-20" };
const lastWeek = { from: "2026-12-14", to: "2026-12-20" };

test.each([
  { from: undefined, to: undefined, why: "no dates" },
  { from: "2026-12-01", to: undefined, why: "no end" },
  { from: undefined, to: "2026-12-07", why: "no start" },
  { from: "2026-12-07", to: "2026-12-01", why: "a start after the end" },
  { from: "2026-12-20", to: "2026-12-21", why: "an end after today" },
  { from: "2026-09-18", to: "2026-12-20", why: "94 days" },
])("$why in the address gives the last seven days", ({ from, to }) => {
  expect(toRange({ from, to }, sunday)).toEqual(lastWeek);
});

test.each([
  { from: "2026-12-20", to: "2026-12-20", why: "one day" },
  { from: "2026-09-19", to: "2026-12-20", why: "93 days" },
  { from: "2025-12-31", to: "2026-01-01", why: "the turn of a year" },
])("$why in the address is the range", ({ from, to }) => {
  expect(toRange({ from, to }, sunday)).toEqual({ from, to });
});

test("the last seven days reach the today of every outlet", () => {
  const today = { from: "2026-12-20", to: "2026-12-21" };

  expect(toRange({}, today)).toEqual({ from: "2026-12-14", to: "2026-12-21" });
});

const closed = outlet("closed", { isActive: false });

test.each([
  { outletId: undefined, inView: [bintaro, denpasar] },
  { outletId: denpasar.id, inView: [denpasar] },
  { outletId: closed.id, inView: [closed] },
  { outletId: "new", inView: [bintaro, denpasar] },
])("$outletId in the address goes by $inView.length outlets", (address) => {
  const outlets = [bintaro, closed, denpasar];

  expect(outletsInView(outlets, address.outletId)).toEqual(address.inView);
});

test("a business whose outlets are all archived goes by all of them", () => {
  expect(outletsInView([closed], undefined)).toEqual([closed]);
});

test("each outlet has the date of its own zone and change of day", () => {
  const atNight = outlet("night", { businessDayCutoff: "04:00" });
  // 00.30 WIB on the 21st, and 01.30 WITA.
  const moment = new Date("2026-12-20T17:30:00.000Z");

  expect(datesAt(moment, [kemang, denpasar, atNight])).toEqual([
    "2026-12-21",
    "2026-12-21",
    "2026-12-20",
  ]);
});
