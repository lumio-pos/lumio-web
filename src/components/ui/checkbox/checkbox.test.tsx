import { screen } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { Checkbox } from "./checkbox.tsx";

type Props = Partial<ComponentProps<typeof Checkbox>>;

function StaffDiscount({ value: initial = false, onChange, ...props }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <Checkbox
      label="Diskon karyawan"
      value={value}
      onChange={(isTicked) => {
        setValue(isTicked);
        onChange?.(isTicked);
      }}
      {...props}
    />
  );
}

const checkbox = () =>
  screen.getByRole("checkbox", { name: "Diskon karyawan" });

test("a click on the label ticks it, and Space clears it", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<StaffDiscount onChange={onChange} />);
  expect(checkbox()).not.toBeChecked();

  await user.click(screen.getByText("Diskon karyawan"));
  expect(checkbox()).toBeChecked();
  expect(checkbox()).toHaveFocus();

  await user.keyboard(" ");
  expect(checkbox()).not.toBeChecked();
  expect(onChange.mock.calls).toEqual([[true], [false]]);
});

test("reads the description, then the error in its place", () => {
  const helper = { description: "Kasir harus memilih staf." };
  const { rerender } = renderPart(<StaffDiscount {...helper} />);
  expect(checkbox()).toBeValid();
  expect(checkbox()).toHaveAccessibleDescription("Kasir harus memilih staf.");

  rerender(<StaffDiscount {...helper} error="Tidak bisa dipilih lagi." />);
  expect(checkbox()).toBeInvalid();
  expect(checkbox()).toHaveAccessibleDescription("Tidak bisa dipilih lagi.");
  expect(
    screen.queryByText("Kasir harus memilih staf."),
  ).not.toBeInTheDocument();
});

test("keeps the focus and the tick, and says it is disabled while it is read-only", async () => {
  const onChange = vi.fn();
  const { user, rerender } = renderPart(<StaffDiscount value autoFocus />);
  expect(checkbox().closest("[aria-disabled]")).toBeNull();

  rerender(<StaffDiscount isReadOnly onChange={onChange} />);
  await user.keyboard(" ");
  await user.click(screen.getByText("Diskon karyawan"));

  expect(checkbox()).toHaveFocus();
  expect(checkbox()).toBeChecked();
  expect(onChange).not.toHaveBeenCalled();
  // On an element around the checkbox it also covers the label.
  expect(checkbox().closest('[aria-disabled="true"]')).toBeInTheDocument();
});
