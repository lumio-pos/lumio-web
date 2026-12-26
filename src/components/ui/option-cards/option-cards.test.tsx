import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { expect, test, vi } from "vitest";
import { OptionCards } from "./option-cards.tsx";

const intervals = [
  {
    id: "month",
    title: "Bulanan",
    figure: "Rp 199.000",
    description: "per outlet per bulan",
  },
  {
    id: "year",
    title: "Tahunan",
    figure: "Rp 1.990.000",
    description: "per outlet per tahun",
    badge: "Hemat 2 bulan",
  },
];

function Interval(props: Partial<ComponentProps<typeof OptionCards>>) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <OptionCards
      label="Cara bayar"
      value={value}
      onChange={setValue}
      options={intervals}
      {...props}
    />
  );
}

test("a group of radio buttons, each named by its title and described by the rest", () => {
  render(<Interval description="Berlaku mulai tagihan berikutnya." />);

  expect(
    screen.getByRole("radiogroup", { name: "Cara bayar" }),
  ).toHaveAccessibleDescription("Berlaku mulai tagihan berikutnya.");
  const [monthly, yearly] = screen.getAllByRole("radio");
  expect(monthly).toHaveAccessibleName("Bulanan");
  expect(monthly).not.toBeChecked();
  expect(yearly).toHaveAccessibleName("Tahunan");
  expect(yearly).toHaveAccessibleDescription(
    "Rp 1.990.000 per outlet per tahun Hemat 2 bulan",
  );
});

test("a card is chosen by a press anywhere on it", async () => {
  const user = userEvent.setup();
  render(<Interval />);

  await user.click(screen.getByText("per outlet per tahun"));

  expect(screen.getByRole("radio", { name: "Tahunan" })).toBeChecked();
});

test("the keyboard comes to the first card, chooses and moves on", async () => {
  const user = userEvent.setup();
  render(<Interval />);

  await user.tab();
  expect(screen.getByRole("radio", { name: "Bulanan" })).toHaveFocus();
  await user.keyboard(" ");
  expect(screen.getByRole("radio", { name: "Bulanan" })).toBeChecked();
  await user.keyboard("{ArrowRight}");

  expect(screen.getByRole("radio", { name: "Tahunan" })).toHaveFocus();
  expect(screen.getByRole("radio", { name: "Tahunan" })).toBeChecked();
});

test("the parent keeps the value, so it can ask before it changes", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Interval value="month" onChange={onChange} />);

  await user.click(screen.getByText("Tahunan"));

  expect(onChange).toHaveBeenCalledExactlyOnceWith("year");
  expect(screen.getByRole("radio", { name: "Bulanan" })).toBeChecked();
});

test("an error takes the place of the helper text", () => {
  render(<Interval description="Bisa diganti nanti." error="Pilih satu." />);

  const group = screen.getByRole("radiogroup");
  expect(group).toBeInvalid();
  expect(group).toHaveAccessibleDescription("Pilih satu.");
  // The focus lands on a card, not on the group.
  expect(
    screen.getByRole("radio", { name: "Bulanan" }),
  ).toHaveAccessibleDescription(/Pilih satu\.$/);
  expect(screen.queryByText("Bisa diganti nanti.")).not.toBeInTheDocument();
});

test("a locked group shows its choice, keeps the focus and changes nothing", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Interval value="year" onChange={onChange} isReadOnly />);

  await user.tab();
  expect(screen.getByRole("radio", { name: "Tahunan" })).toHaveFocus();
  await user.keyboard("{ArrowLeft}");
  await user.click(screen.getByText("Bulanan"));

  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole("radio", { name: "Tahunan" })).toBeChecked();
  expect(screen.getByRole("radiogroup")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("starts with the focus on the chosen card", () => {
  render(<Interval value="year" autoFocus />);

  expect(screen.getByRole("radio", { name: "Tahunan" })).toHaveFocus();
});

test("a form finds the group by its name", () => {
  render(<Interval name="interval" />);

  expect(screen.getByRole("radiogroup")).toHaveAttribute(
    "data-field",
    "interval",
  );
});
