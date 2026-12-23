import { WarningIcon } from "@phosphor-icons/react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { MetricTile, MetricTiles } from "./metric-tile.tsx";

test("a label with its figure and the line under it", () => {
  render(
    <MetricTiles>
      <MetricTile
        label="Menipis"
        figure="2 item"
        caption="Di bawah batas menipis"
        icon={WarningIcon}
        tone="warning"
      />
    </MetricTiles>,
  );

  expect(screen.getByRole("term")).toHaveTextContent(/^Menipis$/);
  expect(
    screen.getAllByRole("definition").map((line) => line.textContent),
  ).toEqual(["2 item", "Di bawah batas menipis"]);
});

test("an amount can break after its currency when the tile is too narrow", () => {
  render(
    <MetricTiles>
      <MetricTile
        label="Nilai stok"
        figure={"Rp\u00a06.842.500"}
        caption="Dari biaya rata-rata"
      />
    </MetricTiles>,
  );

  expect(screen.getAllByRole("definition")[0].textContent).toBe("Rp 6.842.500");
});

test("shows its label while the figure is still to come", () => {
  const { container } = render(
    <MetricTiles isBusy>
      <MetricTile label="Minus" />
    </MetricTiles>,
  );

  expect(container.firstElementChild).toHaveAttribute("aria-busy", "true");
  expect(container).toHaveTextContent(/^Minus$/);
});
