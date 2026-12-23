import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, expect, vi } from "vitest";

// jsdom has no layout. The scroll restoration of the router calls the first,
// StatusBanner the second.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

// react-intl and React report a missing text, a broken message or a wrong
// render only through console.error, so an unexpected call fails the test. A
// test that expects one asserts it and then clears the mock.
beforeEach(() => {
  vi.spyOn(console, "error");
});

afterEach(() => {
  cleanup();
  expect(console.error).not.toHaveBeenCalled();
});

// React Aria reads its first message out 100 ms late, when the file can be done
// and its document gone. Without its place in the page it stays silent.
afterAll(() => {
  document.querySelector("[data-live-announcer]")?.remove();
});
