import { StorefrontIcon } from "@phosphor-icons/react";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { Select } from "./select.tsx";

const outlets = [
  { id: "all", name: "Semua outlet" },
  { id: "bintaro", name: "Kopi Senja · Bintaro" },
  { id: "kemang", name: "Kopi Senja · Kemang" },
];

function OutletSelect({
  initialValue = "all",
  isDisabled,
  onChange,
}: {
  initialValue?: string;
  isDisabled?: boolean;
  onChange?: (id: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <Select
      label="Outlet"
      icon={StorefrontIcon}
      value={value}
      onChange={(id) => {
        setValue(id);
        onChange?.(id);
      }}
      isDisabled={isDisabled}
      options={outlets}
    />
  );
}

test("the field is named by its label and the chosen option", () => {
  render(<OutletSelect />);

  const field = screen.getByRole("button", { name: /Outlet$/ });
  expect(field).toHaveAccessibleName("Semua outlet Outlet");
  expect(field).toHaveTextContent(/^Semua outlet$/);
});

test("a click opens the options with the chosen one marked, and another click chooses", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<OutletSelect onChange={onChange} />);

  await user.click(screen.getByRole("button", { name: /Outlet$/ }));

  const list = screen.getByRole("listbox", { name: "Outlet" });
  expect(
    within(list)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual(["Semua outlet", "Kopi Senja · Bintaro", "Kopi Senja · Kemang"]);
  expect(
    within(list).getByRole("option", { selected: true }),
  ).toHaveAccessibleName("Semua outlet");

  await user.click(
    within(list).getByRole("option", { name: "Kopi Senja · Kemang" }),
  );

  expect(onChange).toHaveBeenCalledExactlyOnceWith("kemang");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Outlet$/ })).toHaveTextContent(
    "Kopi Senja · Kemang",
  );
});

test("the keyboard opens, moves and chooses, and the focus returns to the field", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<OutletSelect onChange={onChange} />);
  const field = screen.getByRole("button", { name: /Outlet$/ });

  await user.tab();
  expect(field).toHaveFocus();
  await user.keyboard("{Enter}{ArrowDown}");
  expect(
    screen.getByRole("option", { name: "Kopi Senja · Bintaro" }),
  ).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(onChange).toHaveBeenCalledExactlyOnceWith("bintaro");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  await waitFor(() => expect(field).toHaveFocus());
});

test("Escape closes the options and changes nothing", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<OutletSelect onChange={onChange} />);
  const field = screen.getByRole("button", { name: /Outlet$/ });

  await user.tab();
  await user.keyboard("{ArrowDown}{ArrowDown}{Escape}");

  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  await waitFor(() => expect(field).toHaveFocus());
  expect(onChange).not.toHaveBeenCalled();
});

test("a disabled field keeps its text and does not open", async () => {
  const user = userEvent.setup();
  render(<OutletSelect isDisabled />);
  const field = screen.getByRole("button", { name: /Outlet$/ });

  expect(field).toBeDisabled();
  expect(field).toHaveTextContent("Semua outlet");
  await user.click(field);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("a value without an option shows no text of React Aria", () => {
  render(<OutletSelect initialValue="archived" />);

  expect(screen.getByRole("button", { name: "Outlet" })).toHaveTextContent(
    /^$/,
  );
});

test("without an icon the field is only its text and its arrow", () => {
  render(
    <Select label="Outlet" value="all" onChange={vi.fn()} options={outlets} />,
  );
  const field = screen.getByRole("button", { name: /Outlet$/ });

  expect(field.querySelectorAll("svg")).toHaveLength(1);
  // The mouse shows a text that is cut.
  expect(within(field).getByTitle("Semua outlet")).toBeInTheDocument();
});
