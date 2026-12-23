import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { expect, test } from "vitest";
import { Badge } from "../badge/badge.tsx";
import { Card } from "./card.tsx";

test("is a part of the page that its title names", () => {
  render(
    <Card
      title="Di kasir"
      description="Yang boleh dilakukan di tablet kasir."
      action={<button type="button">Kosongkan</button>}
    >
      <p>Melayani penjualan</p>
    </Card>,
  );

  const card = within(screen.getByRole("region", { name: "Di kasir" }));
  expect(
    card.getByRole("heading", { level: 2, name: "Di kasir" }),
  ).toBeInTheDocument();
  expect(
    card.getByText("Yang boleh dilakukan di tablet kasir."),
  ).toBeInTheDocument();
  expect(card.getByRole("button", { name: "Kosongkan" })).toBeInTheDocument();
  expect(card.getByText("Melayani penjualan")).toBeInTheDocument();
});

test("a status beside the title is no part of its name", () => {
  render(
    <Card title="Item" badge={<Badge tone="neutral">Direfund</Badge>}>
      Isi
    </Card>,
  );

  expect(screen.getByText("Direfund")).toBeVisible();
  expect(screen.getByRole("region", { name: "Item" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Item" })).toBeInTheDocument();
});

test("leaves no empty paragraph without a description", () => {
  render(<Card title="Info produk">Isi</Card>);

  expect(screen.queryByRole("paragraph")).not.toBeInTheDocument();
});

test("its title names a table in it and takes the focus", () => {
  const titleRef = createRef<HTMLHeadingElement>();
  render(
    <Card title="Grup pilihan" titleId="groups" ref={titleRef}>
      <table aria-labelledby="groups" />
    </Card>,
  );
  expect(screen.getByRole("table", { name: "Grup pilihan" })).toBeVisible();

  titleRef.current?.focus();

  expect(screen.getByRole("heading", { name: "Grup pilihan" })).toHaveFocus();
});
