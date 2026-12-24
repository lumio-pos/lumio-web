import { createIntl } from "react-intl";
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";
import {
  formatCompactRupiah,
  formatDate,
  formatDateRange,
  formatDates,
  formatDateTime,
  formatDay,
  formatOutletTime,
  formatRupiah,
  formatShortDateTime,
  formatShortDay,
  formatTime,
  formatWeekday,
  formatWeekdayDate,
  zoneOfOutlets,
} from "./format.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

// The engine chooses which kind of blank stands after "Rp".
const withPlainBlanks = (text: string) => text.replace(/\s/g, " ");

// In this zone a business date that is taken for an instant is a day too early.
beforeEach(() => {
  vi.stubEnv("TZ", "America/New_York");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

test.each([
  [4_865_000, "Rp 4.865.000"],
  [26_156, "Rp 26.156"],
  [0, "Rp 0"],
  [-54_000, "-Rp 54.000"],
])("writes the amount %d as %s", (amount, text) => {
  expect(withPlainBlanks(formatRupiah(intl, amount))).toBe(text);
});

test.each([
  [5_000, "+Rp 5.000"],
  [-2_000, "-Rp 2.000"],
  [0, "Rp 0"],
])("writes the change %d as %s", (amount, text) => {
  const shown = formatRupiah(intl, amount, { hasSign: true });

  expect(withPlainBlanks(shown)).toBe(text);
});

test("writes an average that rounds to zero without a minus", () => {
  const average = Math.round(-1 / 3);

  expect(withPlainBlanks(formatRupiah(intl, average))).toBe("Rp 0");
});

test.each([
  [4_865_000, "Rp 4,87 jt"],
  [5_250_000, "Rp 5,25 jt"],
  [6_000_000, "Rp 6 jt"],
  [950_000, "Rp 950 rb"],
  [1_300_000_000, "Rp 1,3 M"],
  [0, "Rp 0"],
  [-54_000, "-Rp 54 rb"],
])("shortens the amount %d to %s", (amount, text) => {
  expect(withPlainBlanks(formatCompactRupiah(intl, amount))).toBe(text);
});

test.each([
  ["2026-12-20", "2026-12-20", "Minggu, 20 Des 2026"],
  ["2026-12-20", "2026-12-21", "Minggu, 20 Des–Senin, 21 Des 2026"],
  ["2026-12-31", "2027-01-01", "Kamis, 31 Des 2026–Jumat, 1 Jan 2027"],
])("writes the dates from %s to %s as %s", (from, to, text) => {
  // Not every engine puts blanks around the dash.
  const range = formatDateRange(intl, from, to).replace(/\s*–\s*/, "–");

  expect(range).toBe(text);
});

test.each([
  ["2026-12-14", "Sen 14", "Senin, 14 Des", "Senin"],
  ["2026-12-15", "Sel 15", "Selasa, 15 Des", "Selasa"],
  ["2026-12-16", "Rab 16", "Rabu, 16 Des", "Rabu"],
  ["2026-12-17", "Kam 17", "Kamis, 17 Des", "Kamis"],
  ["2026-12-18", "Jum 18", "Jumat, 18 Des", "Jumat"],
  ["2026-12-19", "Sab 19", "Sabtu, 19 Des", "Sabtu"],
  ["2026-12-20", "Min 20", "Minggu, 20 Des", "Minggu"],
])("writes the day %s as %s, %s and %s", (date, shortDay, day, weekday) => {
  expect(formatShortDay(intl, date)).toBe(shortDay);
  expect(formatDay(intl, date)).toBe(day);
  expect(formatWeekday(intl, date)).toBe(weekday);
});

test.each([
  ["2026-12-20T07:32:00.000Z", "Asia/Jakarta", "14.32", "14.32 WIB"],
  ["2026-12-20T07:32:59.999Z", "Asia/Makassar", "15.32", "15.32 WITA"],
  ["2026-12-20T07:32:00.000Z", "Asia/Jayapura", "16.32", "16.32 WIT"],
  ["2026-12-20T17:05:00.000Z", "Asia/Jakarta", "00.05", "00.05 WIB"],
])("writes %s in %s as %s or %s", (instant, timeZone, time, timeAndZone) => {
  const write = (hasZoneLabel: boolean) =>
    formatTime(intl, instant, { timeZone, hasZoneLabel });

  expect(write(false)).toBe(time);
  expect(write(true)).toBe(timeAndZone);
});

test("writes a date with its short weekday", () => {
  expect(formatWeekdayDate(intl, "2026-12-19")).toBe("Sab, 19 Des");
  expect(formatWeekdayDate(intl, "2027-01-01", { hasYear: true })).toBe(
    "Jum, 1 Jan 2027",
  );
});

const jakarta = { timeZone: "Asia/Jakarta" };
const makassar = { timeZone: "Asia/Makassar" };

test.each([
  { here: "Asia/Jakarta", outlets: [jakarta, jakarta], time: "14.32" },
  { here: "Asia/Singapore", outlets: [makassar], time: "15.32" },
  { here: "Asia/Jakarta", outlets: [makassar], time: "15.32 WITA" },
  { here: "Asia/Jakarta", outlets: [jakarta, makassar], time: "14.32 WIB" },
  { here: "Asia/Jayapura", outlets: [jakarta, makassar], time: "16.32 WIT" },
])("writes the time of $outlets seen from $here", ({ here, outlets, time }) => {
  vi.stubEnv("TZ", here);

  expect(formatOutletTime(intl, "2026-12-20T07:32:00.000Z", outlets)).toBe(
    time,
  );
});

test("writes the seconds for a log", () => {
  const zone = { timeZone: "Asia/Jakarta", hasSeconds: true };

  expect(formatDateTime(intl, "2026-12-20T07:10:05.000Z", zone)).toBe(
    "20 Des 2026, 14.10.05",
  );
});

test("other formats take the same zone of the outlets", () => {
  const instant = "2026-12-20T17:30:00.000Z";
  const write = (outlets: { timeZone: string }[]) =>
    formatDateTime(intl, instant, zoneOfOutlets(intl, instant, outlets));

  expect(write([makassar, makassar])).toBe("21 Des 2026, 01.30 WITA");
  expect(write([])).toBe("20 Des 2026, 12.30");
});

test("writes a date", () => {
  expect(formatDate(intl, "2026-12-18")).toBe("18 Des 2026");
});

test.each([
  ["2026-12-14", "2026-12-20", "14–20 Des 2026"],
  ["2026-12-20", "2026-12-20", "20 Des 2026"],
  ["2026-11-28", "2026-12-03", "28 Nov–3 Des 2026"],
  ["2026-12-28", "2027-01-03", "28 Des 2026–3 Jan 2027"],
])("writes the dates from %s to %s in short as %s", (from, to, text) => {
  // Not every engine puts blanks around the dash.
  const range = formatDates(intl, from, to).replace(/\s*–\s*/, "–");

  expect(range).toBe(text);
});

test.each([
  // The new year has begun in Jayapura, and in Jakarta not yet.
  ["2026-12-31T16:30:00.000Z", "Asia/Jakarta", "31 Des 2026, 23.30", "WIB"],
  ["2026-12-31T16:30:00.000Z", "Asia/Jayapura", "1 Jan 2027, 01.30", "WIT"],
])("writes %s in %s as %s", (instant, timeZone, text, label) => {
  const write = (hasZoneLabel?: boolean) =>
    formatDateTime(intl, instant, { timeZone, hasZoneLabel });

  expect(write()).toBe(text);
  expect(write(true)).toBe(`${text} ${label}`);
});

test.each([
  {
    name: "this year",
    now: "2026-12-31T16:30:00.000Z",
    timeZone: "Asia/Jakarta",
    text: "20 Des, 14.32",
  },
  {
    name: "last year, which it already is in the zone of the outlet",
    now: "2026-12-31T16:30:00.000Z",
    timeZone: "Asia/Jayapura",
    text: "20 Des 2026, 16.32",
  },
])("writes a time of $name as $text", ({ now, timeZone, text }) => {
  vi.setSystemTime(now);
  onTestFinished(() => void vi.useRealTimers());

  expect(
    formatShortDateTime(intl, "2026-12-20T07:32:00.000Z", { timeZone }),
  ).toBe(text);
});
