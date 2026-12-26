import { createIntl } from "react-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { device } from "../../testing/devices.ts";
import { minutesAgo, now } from "../../testing/now.ts";
import { denpasar, kemang } from "../../testing/outlets.ts";
import {
  formatAge,
  formatLastSync,
  formatSilence,
  isConnectedToday,
} from "./device-times.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });
const days = (count: number) => count * 24 * 60;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  vi.stubEnv("TZ", "Asia/Jakarta");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test.each([
  // The clock of the browser can be behind.
  { minutes: -180, text: "Baru saja" },
  { minutes: 0.9, text: "Baru saja" },
  { minutes: 1, text: "1 menit lalu" },
  { minutes: 59.9, text: "59 menit lalu" },
  { minutes: 60, text: "1 jam lalu" },
  { minutes: days(1) - 1, text: "23 jam lalu" },
  { minutes: days(1), text: "19 Des, 14.32" },
  { minutes: days(365), text: "20 Des 2025, 14.32" },
])("says $text after $minutes minutes", ({ minutes, text }) => {
  expect(formatAge(intl, minutesAgo(minutes), kemang)).toBe(text);
});

test("a time is that of the outlet, and names the zone when it is not the one here", () => {
  const instant = "2026-12-12T17:40:00.000Z";
  expect(formatAge(intl, instant, kemang)).toBe("13 Des, 00.40");
  expect(formatAge(intl, instant, denpasar)).toBe("13 Des, 01.40 WITA");
  // The names of the outlets can be missing.
  expect(formatAge(intl, instant, undefined)).toBe("13 Des, 00.40");
});

test("a device that never synced has no time", () => {
  expect(
    formatLastSync(intl, device(kemang, { lastSyncAt: null }), kemang),
  ).toBe("Belum pernah");
});

test.each([
  { lastContact: days(8) - 1, text: "Tidak tersambung 7 hari" },
  { lastContact: days(8), text: "Tidak tersambung 8 hari" },
  // The clock of the browser is behind.
  { lastContact: days(-2), text: "Tidak tersambung 7 hari" },
])("counts whole days without contact: $text", ({ lastContact, text }) => {
  const till = device(kemang, { lastContactAt: minutesAgo(lastContact) });
  expect(formatSilence(intl, till)).toBe(text);
});

test("today is the day of the outlet", () => {
  // The next day has started in Denpasar only.
  vi.setSystemTime("2026-12-20T16:30:00.000Z");
  const till = device(kemang, { enrolledAt: "2026-12-20T15:30:00.000Z" });
  expect(isConnectedToday(intl, till, kemang)).toBe(true);
  expect(isConnectedToday(intl, till, denpasar)).toBe(false);
});
