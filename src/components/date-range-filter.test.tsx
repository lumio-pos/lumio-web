import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { type ComponentProps, useRef, useState } from "react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../testing/render-part.tsx";
import { type DateRange, DateRangeFilter } from "./date-range-filter.tsx";
import { Button } from "./ui/button/button.tsx";

type Props = Partial<ComponentProps<typeof DateRangeFilter>>;

const lastWeek = { from: "2026-12-14", to: "2026-12-20" };

function Filter({ value: initial, onChange, ...props }: Props) {
  const [value, setValue] = useState<DateRange | undefined>(initial);
  return (
    <DateRangeFilter
      label="Tanggal"
      value={value}
      onChange={(range) => {
        setValue(range);
        onChange?.(range);
      }}
      today={{ from: "2026-12-20", to: "2026-12-20" }}
      {...props}
    />
  );
}

/** Opens the filter by the keyboard. */
async function openFilter(props: Props) {
  const onChange = vi.fn();
  const { user } = renderPart(<Filter onChange={onChange} {...props} />);
  await user.tab();
  await user.keyboard("{Enter}");
  const panel = await screen.findByRole("dialog", { name: "Tanggal" });
  return { user, onChange, panel: within(panel) };
}

type Panel = Awaited<ReturnType<typeof openFilter>>["panel"];

/** Types from the day on, and the focus moves by itself. */
async function type(
  user: UserEvent,
  panel: Panel,
  field: "Dari" | "Sampai",
  keys: string,
) {
  const group = panel.getByRole("group", { name: field });
  await user.click(within(group).getAllByRole("spinbutton")[0]);
  await user.keyboard(keys);
}

const trigger = () => screen.getByRole("button", { name: /Tanggal$/ });

test("the button shows the range and its days", () => {
  renderPart(<Filter value={lastWeek} />);

  expect(trigger()).toHaveTextContent("14–20 Des 2026 · 7 hari");
});

test("one day shows its weekday and no number of days", () => {
  renderPart(<Filter value={{ from: "2026-12-19", to: "2026-12-19" }} />);

  expect(trigger()).toHaveTextContent(/^Sab, 19 Des 2026Tanggal$/);
});

test("the panel starts at the preset with the same dates", async () => {
  const { panel } = await openFilter({ value: lastWeek });

  expect(
    panel
      .getAllByRole("button")
      .slice(0, 6)
      .map((preset) => preset.textContent),
  ).toEqual([
    "Hari ini",
    "Kemarin",
    "7 hari terakhir",
    "30 hari terakhir",
    "Bulan ini",
    "Bulan lalu",
  ]);
  const chosen = panel.getByRole("button", { pressed: true });
  expect(chosen).toHaveTextContent("7 hari terakhir");
  expect(chosen).toHaveFocus();
});

test.each([
  ["Hari ini", "2026-12-20", "2026-12-20"],
  ["Kemarin", "2026-12-19", "2026-12-19"],
  ["7 hari terakhir", "2026-12-14", "2026-12-20"],
  ["30 hari terakhir", "2026-11-21", "2026-12-20"],
  ["Bulan ini", "2026-12-01", "2026-12-20"],
  ["Bulan lalu", "2026-11-01", "2026-11-30"],
])("%s applies at once", async (name, from, to) => {
  const { user, onChange, panel } = await openFilter({
    value: { from: "2026-10-02", to: "2026-10-03" },
  });

  await user.click(panel.getByRole("button", { name }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith({ from, to });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger()).toHaveFocus());
});

test("last month is the whole month before, in a new year too", async () => {
  const { user, onChange, panel } = await openFilter({
    value: lastWeek,
    today: { from: "2027-01-31", to: "2027-01-31" },
  });

  await user.click(panel.getByRole("button", { name: "Bulan lalu" }));

  expect(onChange).toHaveBeenCalledWith({
    from: "2026-12-01",
    to: "2026-12-31",
  });
});

test("the presets cover every outlet when they are on two dates", async () => {
  const { user, onChange, panel } = await openFilter({
    value: lastWeek,
    today: { from: "2026-12-20", to: "2026-12-21" },
  });

  await user.click(panel.getByRole("button", { name: "Hari ini" }));

  expect(onChange).toHaveBeenCalledWith({
    from: "2026-12-20",
    to: "2026-12-21",
  });
});

test("the arrow keys move between the presets, and Tab leaves them", async () => {
  const { user, onChange, panel } = await openFilter({ value: lastWeek });

  await user.keyboard("{Tab}");
  expect(
    within(panel.getByRole("group", { name: "Dari" })).getAllByRole(
      "spinbutton",
    )[0],
  ).toHaveFocus();
  await user.keyboard("{Shift>}{Tab}{/Shift}{ArrowUp}{Enter}");

  expect(onChange).toHaveBeenCalledWith({
    from: "2026-12-19",
    to: "2026-12-19",
  });
});

test("two dates are typed as digits and sent with Enter", async () => {
  const { user, onChange, panel } = await openFilter({ value: lastWeek });

  await type(user, panel, "Dari", "01112026");
  await type(user, panel, "Sampai", "15112026{Enter}");

  expect(onChange).toHaveBeenCalledExactlyOnceWith({
    from: "2026-11-01",
    to: "2026-11-15",
  });
  expect(trigger()).toHaveTextContent("1–15 Nov 2026 · 15 hari");
});

test("a year of two digits is one of this century", async () => {
  const { user, onChange, panel } = await openFilter({ value: lastWeek });

  await type(user, panel, "Dari", "011126");
  await user.click(panel.getByRole("button", { name: "Terapkan" }));

  expect(onChange).toHaveBeenCalledWith({
    from: "2026-11-01",
    to: "2026-12-20",
  });
});

test.each([
  ["Dari", "21122026", "Tanggal awal tidak boleh setelah tanggal akhir."],
  ["Sampai", "21122026", "Pilih tanggal sampai hari ini."],
  ["Dari", "18092026", "Maksimal 93 hari dalam satu laporan."],
] as const)("%s %s is refused", async (field, digits, message) => {
  const { user, onChange, panel } = await openFilter({
    value: lastWeek,
    maxDays: 93,
  });

  await type(user, panel, field, digits);
  expect(panel.queryByText(message)).not.toBeInTheDocument();
  await user.click(panel.getByRole("button", { name: "Terapkan" }));

  expect(onChange).not.toHaveBeenCalled();
  expect(panel.getByText(message)).toBeInTheDocument();
  expect(document.activeElement).toBeInvalid();
  expect(document.activeElement).toHaveAccessibleDescription(
    new RegExp(message),
  );
});

test.each([
  ["an empty day", "{Backspace}{Backspace}"],
  ["a day 0", "0"],
  ["31 November", "3111"],
  ["a year of three digits", "1412202"],
])("%s is refused and not replaced by another date", async (_, keys) => {
  const { user, onChange, panel } = await openFilter({ value: lastWeek });

  await type(user, panel, "Dari", `${keys}{Enter}`);

  expect(onChange).not.toHaveBeenCalled();
  expect(panel.getByText("Isi tanggalnya.")).toBeInTheDocument();
});

test("a slash ends a day or a month of one digit", async () => {
  const { user, onChange, panel } = await openFilter({ value: lastWeek });

  await type(user, panel, "Dari", "1/9/2026");
  await type(user, panel, "Sampai", "14/12/2026{Enter}");

  expect(onChange).toHaveBeenCalledExactlyOnceWith({
    from: "2026-09-01",
    to: "2026-12-14",
  });
});

test("93 days with both ends are allowed", async () => {
  const { user, onChange, panel } = await openFilter({
    value: lastWeek,
    maxDays: 93,
  });

  await type(user, panel, "Dari", "19092026");
  await user.click(panel.getByRole("button", { name: "Terapkan" }));

  expect(onChange).toHaveBeenCalledWith({
    from: "2026-09-19",
    to: "2026-12-20",
  });
});

test("no limit shows its own name and starts with empty dates", async () => {
  const { user, onChange, panel } = await openFilter({
    allLabel: "Semua tanggal",
  });
  expect(panel.getByRole("button", { pressed: true })).toHaveTextContent(
    "Semua tanggal",
  );

  await user.click(panel.getByRole("button", { name: "Terapkan" }));
  expect(panel.getAllByText("Isi tanggalnya.")).toHaveLength(2);
  await type(user, panel, "Dari", "01122026");
  expect(panel.getAllByText("Isi tanggalnya.")).toHaveLength(1);

  await user.click(panel.getByRole("button", { name: "Kemarin" }));
  await user.click(trigger());
  await user.click(screen.getByRole("button", { name: "Semua tanggal" }));
  expect(onChange).toHaveBeenLastCalledWith(undefined);
  expect(trigger()).toHaveTextContent(/^Semua tanggal/);
});

test("Batal and Escape change nothing and give the focus back", async () => {
  const { user, onChange, panel } = await openFilter({ value: lastWeek });
  await type(user, panel, "Dari", "01112026");
  await user.click(panel.getByRole("button", { name: "Batal" }));
  await waitFor(() => expect(trigger()).toHaveFocus());

  await user.keyboard("{Enter}");
  expect(
    within(screen.getByRole("group", { name: "Dari" }))
      .getAllByRole("spinbutton")
      .map((part) => part.textContent),
  ).toEqual(["14", "12", "2026"]);
  // From a part of a date, which takes most keys for itself.
  await user.tab();
  await user.keyboard("{Escape}");

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
});

function FilterWithShortcut() {
  const filterRef = useRef<HTMLButtonElement>(null);
  const open = () => {
    filterRef.current?.focus();
    filterRef.current?.click();
  };
  return (
    <>
      <Filter value={lastWeek} ref={filterRef} />
      <Button onPress={open}>Ubah tanggal</Button>
    </>
  );
}

test("another button can open the filter, which then has the focus", async () => {
  const { user } = renderPart(<FilterWithShortcut />);

  await user.click(screen.getByRole("button", { name: "Ubah tanggal" }));
  const dialog = await screen.findByRole("dialog", { name: "Tanggal" });
  // A frame later, because React Aria takes the click of a script for one of a
  // screen reader.
  await waitFor(() =>
    expect(dialog).toContainElement(document.activeElement as HTMLElement),
  );
  await user.keyboard("{Escape}");

  await waitFor(() => expect(trigger()).toHaveFocus());
});

test("the hint stands under the fields", async () => {
  const { panel } = await openFilter({
    value: lastWeek,
    hint: "Hari bisnis tiap outlet.",
  });

  expect(panel.getByText("Hari bisnis tiap outlet.")).toBeInTheDocument();
});
