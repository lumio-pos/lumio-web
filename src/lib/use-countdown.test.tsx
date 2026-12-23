import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { formatCountdown, useCountdown } from "./use-countdown.ts";

const start = new Date("2026-12-23T09:00:00+07:00").getTime();

beforeEach(() => {
  vi.useFakeTimers({ now: start });
});
afterEach(() => {
  vi.useRealTimers();
});

const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function Countdown({ until }: { until: number }) {
  return <p role="timer">{useCountdown(until)}</p>;
}
const shown = () => screen.getByRole("timer").textContent;

test("counts whole seconds down to 0 and stays there", () => {
  render(<Countdown until={start + 3000} />);
  expect(shown()).toBe("3");

  pass(1000);
  expect(shown()).toBe("2");
  pass(1750);
  expect(shown()).toBe("1");
  pass(250);
  expect(shown()).toBe("0");
  pass(60_000);
  expect(shown()).toBe("0");
});

test("starts again at once for a new wait", () => {
  const { rerender } = render(<Countdown until={0} />);
  expect(shown()).toBe("0");
  pass(30_100);

  rerender(<Countdown until={Date.now() + 120_000} />);

  expect(shown()).toBe("120");
});

test("is right again after the computer slept", () => {
  render(<Countdown until={start + 120_000} />);

  // The clock goes on while no timer fires.
  vi.setSystemTime(start + 90_000);
  pass(250);
  expect(shown()).toBe("30");

  vi.setSystemTime(start + 3_600_000);
  pass(250);
  expect(shown()).toBe("0");
});

test.each([
  [0, "0:00"],
  [9, "0:09"],
  [60, "1:00"],
  [102, "1:42"],
  [3600, "60:00"],
])("writes %i seconds as %s", (seconds, text) => {
  expect(formatCountdown(seconds)).toBe(text);
});
