import { StorefrontIcon } from "@phosphor-icons/react";
import { screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { SelectField } from "./select-field.tsx";

const zones = [
  { id: "wib", name: "WIB · Waktu Indonesia Barat", chosenName: "WIB" },
  { id: "wita", name: "WITA · Waktu Indonesia Tengah" },
];

type Props = Partial<ComponentProps<typeof SelectField>>;

function ZoneField({ value: initial = null, onChange, ...props }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <SelectField
      label="Zona waktu"
      value={value}
      onChange={(id) => {
        setValue(id);
        onChange?.(id);
      }}
      options={zones}
      placeholder="Pilih zona waktu"
      {...props}
    />
  );
}

const field = () => screen.getByRole("button", { name: /Zona waktu$/ });

test("shows the placeholder, then what a click chose", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<ZoneField onChange={onChange} />);
  expect(field()).toHaveTextContent(/^Pilih zona waktu$/);

  await user.click(field());
  const menu = screen.getByRole("listbox", { name: "Zona waktu" });
  expect(
    within(menu)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual(["WIB · Waktu Indonesia Barat", "WITA · Waktu Indonesia Tengah"]);
  await user.click(within(menu).getByRole("option", { name: /^WITA/ }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith("wita");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(field()).toHaveTextContent(/^WITA · Waktu Indonesia Tengah$/);
});

test("an icon stands in the field and is no part of its name", () => {
  renderPart(<ZoneField value="wita" icon={StorefrontIcon} />);

  expect(field()).toHaveAccessibleName(
    "WITA · Waktu Indonesia Tengah Zona waktu",
  );
  // The arrow is the other one.
  expect(field().querySelectorAll("svg")).toHaveLength(2);
});

test("the closed field can show a shorter text than the menu", async () => {
  const { user } = renderPart(<ZoneField value="wib" />);
  expect(field()).toHaveAccessibleName("WIB Zona waktu");

  await user.click(field());
  expect(screen.getByRole("option", { selected: true })).toHaveTextContent(
    "WIB · Waktu Indonesia Barat",
  );
});

test("the keyboard opens and chooses, and the focus returns to the field", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<ZoneField autoFocus onChange={onChange} />);
  expect(field()).toHaveFocus();

  await user.keyboard("{Enter}{ArrowDown}{Enter}");

  expect(onChange).toHaveBeenCalledExactlyOnceWith("wita");
  await waitFor(() => expect(field()).toHaveFocus());
});

test("reads the helper text, then the error in its place", () => {
  const helper = { description: "Dipakai di semua laporan." };
  const { rerender } = renderPart(<ZoneField {...helper} />);
  expect(field()).toHaveAccessibleDescription("Dipakai di semua laporan.");

  rerender(<ZoneField {...helper} error="Pilih zona waktu dulu." />);
  expect(field()).toHaveAccessibleDescription("Pilih zona waktu dulu.");
  expect(
    screen.queryByText("Dipakai di semua laporan."),
  ).not.toBeInTheDocument();
});

test("a read-only field keeps the focus and the choice", async () => {
  const onChange = vi.fn();
  const { user, rerender } = renderPart(
    <ZoneField value="wib" autoFocus onChange={onChange} />,
  );
  expect(field().closest("[aria-disabled]")).toBeNull();

  rerender(<ZoneField isReadOnly onChange={onChange} />);
  // An arrow and a letter choose without opening the menu.
  await user.keyboard("{Enter}{ArrowRight}w");
  await user.click(field());

  expect(field()).toHaveFocus();
  expect(field()).toHaveAttribute("aria-disabled", "true");
  expect(field()).toHaveTextContent(/^WIB$/);
  expect(onChange).not.toHaveBeenCalled();

  rerender(<ZoneField onChange={onChange} />);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("a value without an option shows no text of React Aria", () => {
  renderPart(<ZoneField value="wit" />);

  expect(screen.getByRole("button", { name: "Zona waktu" })).toHaveTextContent(
    /^$/,
  );
});
