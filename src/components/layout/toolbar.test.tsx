import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Toolbar } from "./toolbar.tsx";

test("the count comes into a live region that was there before it", () => {
  const { container, rerender } = render(<Toolbar>Filter</Toolbar>);
  const region = container.querySelector("[aria-live=polite]");
  expect(region).toBeEmptyDOMElement();

  rerender(<Toolbar end="48 produk">Filter</Toolbar>);

  expect(screen.getByText("48 produk")).toBe(region);
});
