import { expect, onTestFinished, test, vi } from "vitest";
import { randomPin } from "./pin.ts";

test("makes six digits and keeps a zero in front", () => {
  const bytes = [250, 0, 255, 17, 249, 10, 123, 8, 99];
  const random = vi
    .spyOn(crypto, "getRandomValues")
    .mockImplementation((array) => {
      (array as Uint8Array)[0] = bytes.shift() ?? 0;
      return array;
    });
  onTestFinished(() => random.mockRestore());

  // 250 and 255 would make some digits more likely, so they are left out.
  expect(randomPin()).toBe("079038");
});

test("makes another one each time", () => {
  const pins = Array.from({ length: 20 }, randomPin);
  expect(new Set(pins).size).toBeGreaterThan(15);
  expect(pins.every((pin) => /^\d{6}$/.test(pin))).toBe(true);
});
