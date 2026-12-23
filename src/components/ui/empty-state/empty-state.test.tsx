import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { EmptyState } from "./empty-state.tsx";

test("shows its title, description and action", () => {
  render(
    <EmptyState
      icon={WarningCircleIcon}
      title="Penjualan belum bisa dibuka"
      description="Bagian lain tetap bisa dipakai. Coba lagi sebentar lagi."
      action={<button type="button">Coba lagi</button>}
    />,
  );

  expect(
    screen.getByRole("heading", { name: "Penjualan belum bisa dibuka" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Bagian lain tetap bisa dipakai. Coba lagi sebentar lagi.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
});

test("leaves no empty paragraph without a description", () => {
  render(
    <EmptyState icon={CheckCircleIcon} title="Tidak ada yang perlu dicek" />,
  );

  expect(screen.getByRole("heading")).toHaveTextContent(
    "Tidak ada yang perlu dicek",
  );
  expect(screen.queryByRole("paragraph")).not.toBeInTheDocument();
});
