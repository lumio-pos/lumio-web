import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Toolbar } from "./toolbar.tsx";

test("the count comes into a live region that was there before it", () => {
  const { container, rerender } = render(
    <Toolbar end={undefined}>Filter</Toolbar>,
  );
  const region = container.querySelector("[aria-live=polite]");
  expect(region).toBeEmptyDOMElement();

  rerender(<Toolbar end="48 produk">Filter</Toolbar>);

  expect(screen.getByText("48 produk")).toBe(region);
});

test("a page that does not count its rows has no place for it", () => {
  const { container } = render(<Toolbar>Filter</Toolbar>);

  expect(container.querySelector("[aria-live]")).not.toBeInTheDocument();
});
