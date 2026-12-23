import { render, screen } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { expect, test } from "vitest";
import { addDays } from "../../lib/business-date.ts";
import { SalesChart } from "./sales-chart.tsx";

/** Shows seven days with these figures, the last one on 20 December. */
function renderChart(figures: number[]) {
  const days = figures.map((netAmount, index) => ({
    date: addDays("2026-12-14", index),
    netAmount,
  }));
  render(
    <IntlProvider locale="id" defaultLocale="id">
      <SalesChart days={days} />
    </IntlProvider>,
  );
}

test("names the days, and today in words", () => {
  renderChart([3, 1, 4, 1, 5, 9, 2]);

  for (const day of ["Sen 14", "Sel 15", "Rab 16", "Kam 17", "Jum 18"]) {
    expect(screen.getByText(day)).toBeInTheDocument();
  }
  expect(screen.getByText("Hari ini")).toBeInTheDocument();
  expect(screen.queryByText("Min 20")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { current: "date" })).toHaveAccessibleName(
    /^Minggu, 20 Des: Rp\s2$/,
  );
});

test("writes the value of today alone above the bars", () => {
  renderChart([0, 0, 0, 0, 0, 5_250_000, 4_865_000]);

  expect(screen.getByText("Rp 4,87 jt")).toBeInTheDocument();
  expect(screen.queryByText("Rp 5,25 jt")).not.toBeInTheDocument();
});

test.each([
  { highest: 5_250_000, scale: ["0", "2 jt", "4 jt", "6 jt"] },
  { highest: 6_000_000, scale: ["0", "2 jt", "4 jt", "6 jt"] },
  { highest: 6_000_001, scale: ["0", "2,5 jt", "5 jt", "7,5 jt"] },
  { highest: 7_500_001, scale: ["0", "5 jt", "10 jt", "15 jt"] },
  { highest: 15_000_001, scale: ["0", "10 jt", "20 jt", "30 jt"] },
  { highest: 3_000_000, scale: ["0", "1 jt", "2 jt", "3 jt"] },
  { highest: 1_200_000, scale: ["0", "500 rb", "1 jt", "1,5 jt"] },
  { highest: 18_000, scale: ["0", "10 rb", "20 rb", "30 rb"] },
  { highest: 1_200_000_000, scale: ["0", "500 jt", "1 M", "1,5 M"] },
  { highest: 0, scale: ["0"] },
])("the scale for $highest is $scale", ({ highest, scale }) => {
  renderChart([-54_000, 0, highest, 0, 0, 0, -1]);

  for (const step of scale) {
    expect(screen.getByText(step)).toBeInTheDocument();
  }
  expect(screen.getAllByText(/^[\d,]+( rb| jt| M)?$/)).toHaveLength(
    scale.length,
  );
});

test("a bar is as high as its share of the scale, and none is below zero", () => {
  renderChart([3_420_000, 6_000_000, -54_000, 0, 0, 0, 4_865_000]);

  const shares = screen
    .getAllByRole("listitem")
    .map(({ style }) => Number(style.getPropertyValue("--share")));
  expect(shares).toEqual([0.57, 1, 0, 0, 0, 0, 4_865_000 / 6_000_000]);
});
