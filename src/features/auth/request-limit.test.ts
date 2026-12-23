import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createRequestLimit } from "./request-limit.ts";

const minute = 60_000;
const start = new Date("2026-12-23T09:00:00+07:00").getTime();
const email = "rina@contoh.id";

beforeEach(() => {
  vi.useFakeTimers({ now: start });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (minutes: number) => vi.setSystemTime(start + minutes * minute);

function createCodeLimit() {
  const limit = createRequestLimit(60 * minute);
  const waitInMinutes = (address = email) =>
    Math.max(0, limit.opensAt(address) - Date.now()) / minute;
  return { ...limit, waitInMinutes };
}

test("the first request is free", () => {
  expect(createCodeLimit().waitInMinutes()).toBe(0);
});

test("a repeat waits for 2 minutes after the last request", () => {
  const limit = createCodeLimit();
  limit.record(email);
  expect(limit.waitInMinutes()).toBe(2);

  at(1.5);
  expect(limit.waitInMinutes()).toBe(0.5);

  at(2);
  expect(limit.waitInMinutes()).toBe(0);
  limit.record(email);
  expect(limit.waitInMinutes()).toBe(2);
});

test("the third request closes the window that began with the first", () => {
  const limit = createCodeLimit();
  limit.record(email);
  at(10);
  limit.record(email);
  at(20);
  limit.record(email);
  expect(limit.waitInMinutes()).toBe(40);

  // The window now begins with the second request.
  at(60);
  expect(limit.waitInMinutes()).toBe(0);
  limit.record(email);
  expect(limit.waitInMinutes()).toBe(10);
});

test("a third request late in the window still waits for 2 minutes", () => {
  const limit = createCodeLimit();
  limit.record(email);
  at(10);
  limit.record(email);
  at(59);
  limit.record(email);

  expect(limit.waitInMinutes()).toBe(2);
});

test("a request after the window starts a new one", () => {
  const limit = createCodeLimit();
  limit.record(email);
  at(2);
  limit.record(email);
  at(4);
  limit.record(email);
  at(120);
  limit.record(email);

  expect(limit.waitInMinutes()).toBe(2);
});

test("each address has its own wait, whatever its case and blanks", () => {
  const limit = createCodeLimit();
  limit.record(" Rina@Contoh.ID ");

  expect(limit.waitInMinutes(email)).toBe(2);
  expect(limit.waitInMinutes("budi@contoh.id")).toBe(0);
});

test("a clock that was set back opens the wait instead of growing it", () => {
  const limit = createCodeLimit();
  limit.record(email);
  at(-600);

  expect(limit.waitInMinutes()).toBe(0);
  limit.record(email);
  expect(limit.waitInMinutes()).toBe(2);
});
