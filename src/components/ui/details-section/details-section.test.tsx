import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, test } from "vitest";
import { DetailsSection, DetailsText } from "./details-section.tsx";

test("a section has its title, what it says, and what can be done", () => {
  render(
    <DetailsSection
      title="PIN kasir"
      aside="2 dari 4"
      actions={<button type="button">Atur ulang PIN</button>}
    >
      <DetailsText>Sudah diatur.</DetailsText>
    </DetailsSection>,
  );

  expect(
    screen.getByRole("heading", { level: 3, name: "PIN kasir" }),
  ).toBeVisible();
  expect(screen.getByText("2 dari 4")).toBeVisible();
  expect(screen.getByText("Sudah diatur.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Atur ulang PIN" })).toBeVisible();
});

test("the title takes the focus of a button that goes away", () => {
  const titleRef = createRef<HTMLHeadingElement>();
  render(
    <DetailsSection title="PIN kasir" titleRef={titleRef}>
      <DetailsText>Sudah diatur.</DetailsText>
    </DetailsSection>,
  );

  titleRef.current?.focus();

  expect(screen.getByRole("heading", { name: "PIN kasir" })).toHaveFocus();
});
