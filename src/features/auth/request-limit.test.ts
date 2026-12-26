import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { hold } from "../../testing/hold.ts";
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

function createCodeLimit(send = () => Promise.resolve()) {
  const limit = createRequestLimit(60 * minute, send);
  const waitInMinutes = (address = email) =>
    Math.max(0, limit.opensAt(address) - Date.now()) / minute;
  return { ...limit, waitInMinutes };
}

test("the first request is free", () => {
  expect(createCodeLimit().waitInMinutes()).toBe(0);
});

test("a repeat waits for 2 minutes after the last request", async () => {
  const limit = createCodeLimit();
  await limit.ask(email);
  expect(limit.waitInMinutes()).toBe(2);

  at(1.5);
  expect(limit.waitInMinutes()).toBe(0.5);

  at(2);
  expect(limit.waitInMinutes()).toBe(0);
  await limit.ask(email);
  expect(limit.waitInMinutes()).toBe(2);
});

test("the third request closes the window that began with the first", async () => {
  const limit = createCodeLimit();
  await limit.ask(email);
  at(10);
  await limit.ask(email);
  at(20);
  await limit.ask(email);
  expect(limit.waitInMinutes()).toBe(40);

  // The window now begins with the second request.
  at(60);
  expect(limit.waitInMinutes()).toBe(0);
  await limit.ask(email);
  expect(limit.waitInMinutes()).toBe(10);
});

test("a third request late in the window still waits for 2 minutes", async () => {
  const limit = createCodeLimit();
  await limit.ask(email);
  at(10);
  await limit.ask(email);
  at(59);
  await limit.ask(email);

  expect(limit.waitInMinutes()).toBe(2);
});

test("a request after the window starts a new one", async () => {
  const limit = createCodeLimit();
  await limit.ask(email);
  at(2);
  await limit.ask(email);
  at(4);
  await limit.ask(email);
  at(120);
  await limit.ask(email);

  expect(limit.waitInMinutes()).toBe(2);
});

test("each address has its own wait, whatever its case and blanks", async () => {
  const limit = createCodeLimit();
  await limit.ask(" Rina@Contoh.ID ");

  expect(limit.waitInMinutes(email)).toBe(2);
  expect(limit.waitInMinutes("budi@contoh.id")).toBe(0);
});

test("a clock that was set back opens the wait instead of growing it", async () => {
  const limit = createCodeLimit();
  await limit.ask(email);
  at(-600);

  expect(limit.waitInMinutes()).toBe(0);
  await limit.ask(email);
  expect(limit.waitInMinutes()).toBe(2);
});

test("sends nothing while the wait runs", async () => {
  const send = vi.fn(() => Promise.resolve());
  const limit = createCodeLimit(send);
  await limit.ask(email);
  at(1);
  await limit.ask(email);
  expect(send).toHaveBeenCalledOnce();
  expect(limit.waitInMinutes()).toBe(1);

  at(2);
  await limit.ask(email);
  expect(send).toHaveBeenCalledTimes(2);
});

test("joins a request that is still open, whatever the case of the address", async () => {
  const { released, release } = hold();
  const send = vi.fn(() => released);
  const limit = createCodeLimit(send);
  const first = limit.ask(email);
  const second = limit.ask("Rina@Contoh.ID");
  release();
  await Promise.all([first, second]);

  expect(send).toHaveBeenCalledOnce();
  expect(limit.waitInMinutes()).toBe(2);
});

test("a failed request starts no wait", async () => {
  const limit = createCodeLimit(() => Promise.reject(new Error("offline")));

  await expect(limit.ask(email)).rejects.toThrow("offline");
  expect(limit.waitInMinutes()).toBe(0);
});
