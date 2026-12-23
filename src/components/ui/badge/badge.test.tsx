import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Badge } from "./badge.tsx";

test("the neutral tone has no icon", () => {
  const { container } = render(<Badge tone="neutral">Arsip</Badge>);

  expect(screen.getByText("Arsip")).toBeInTheDocument();
  expect(container.querySelector("svg")).not.toBeInTheDocument();
});

test.each(["success", "warning", "error"] as const)(
  "the tone %s has an icon that adds nothing to the text",
  (tone) => {
    const { container } = render(<Badge tone={tone}>26 jam lalu</Badge>);

    expect(screen.getByText("26 jam lalu")).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  },
);
