import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Badge } from "./badge.tsx";

test("only the warning tone has an icon, and it adds nothing to the text", () => {
  const { container, rerender } = render(
    <Badge tone="neutral">2 menit lalu</Badge>,
  );
  expect(screen.getByText("2 menit lalu")).toBeInTheDocument();
  expect(container.querySelector("svg")).not.toBeInTheDocument();

  rerender(<Badge tone="warning">26 jam lalu</Badge>);
  expect(screen.getByText("26 jam lalu")).toBeInTheDocument();
  expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});
