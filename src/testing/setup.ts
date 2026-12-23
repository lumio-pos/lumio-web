import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, vi } from "vitest";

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
