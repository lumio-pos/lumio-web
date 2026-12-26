import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, expect, vi } from "vitest";

// jsdom has no layout. The scroll restoration of the router calls the first,
// StatusBanner the second.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

// Nor does it have media queries. This one follows `resizeWindow`.
window.matchMedia = (query) => {
  const minWidth = Number(/^\(min-width: (\d+)px\)$/.exec(query)?.[1]);
  return {
    get matches() {
      return window.innerWidth >= minWidth;
    },
    addEventListener: (_type: string, listener: () => void) =>
      window.addEventListener("resize", listener),
    removeEventListener: (_type: string, listener: () => void) =>
      window.removeEventListener("resize", listener),
  } as MediaQueryList;
};

// The first test of a file also loads the code of its page. On a busy machine
// that takes longer than the usual second.
configure({ asyncUtilTimeout: 3000 });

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
