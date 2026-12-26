import { screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { DecimalField } from "./decimal-field.tsx";

type Props = Partial<Parameters<typeof DecimalField>[0]>;

function Quantity({ value: initial = "", onChange, ...props }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <DecimalField
      label="Jumlah"
      suffix="ml"
      hasThousands
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

const field = () => screen.getByRole("textbox", { name: "Jumlah" });

test("asks a phone for digits and reads the unit with the field", () => {
  renderPart(<Quantity />);

  expect(field()).toHaveAttribute("inputmode", "decimal");
  expect(field()).toHaveAccessibleDescription("ml");
});

test.each([
  ["1800,50", "1.800,5"],
  ["1.800", "1.800"],
  ["0,125", "0,125"],
  [",5", "0,5"],
])(
  "groups the quantity %s as %s when the person leaves",
  async (typed, shown) => {
    const { user } = renderPart(<Quantity />);

    await user.type(field(), typed);
    expect(field()).toHaveValue(typed);
    await user.tab();

    expect(field()).toHaveValue(shown);
  },
);

test.each(["1.5", "dua", "1,2,3"])(
  "leaves %s as it is, for the person to mend",
  async (typed) => {
    const { user } = renderPart(<Quantity />);

    await user.type(field(), typed);
    await user.tab();

    expect(field()).toHaveValue(typed);
  },
);

test("drops no digit behind the comma", async () => {
  const { user } = renderPart(<Quantity />);

  await user.type(field(), "1,23456");
  await user.tab();

  expect(field()).toHaveValue("1,23456");
});

test("shows a percentage with a comma and without groups", async () => {
  const { user } = renderPart(
    <Quantity suffix={undefined} hasThousands={false} />,
  );

  await user.type(field(), "12.5");
  await user.tab();
  expect(field()).toHaveValue("12,5");

  await user.clear(field());
  await user.type(field(), "1000");
  await user.tab();
  expect(field()).toHaveValue("1000");
});

test.each([
  ["50", "+50"],
  ["-1800,5", "−1.800,5"],
])("shows the change %s as %s", async (typed, shown) => {
  const { user } = renderPart(<Quantity hasSign />);

  // The number pad of a phone can lack the minus.
  expect(field()).not.toHaveAttribute("inputmode");
  await user.type(field(), typed);
  await user.tab();

  expect(field()).toHaveValue(shown);
});

test("reports no change for somebody who only passes through", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Quantity value="1.800" onChange={onChange} />);

  await user.tab();
  await user.tab();

  expect(onChange).not.toHaveBeenCalled();
});

test("names the column of a small field while it is empty", async () => {
  const { user } = renderPart(
    <Quantity size="small" isLabelHidden placeholder="Jumlah" />,
  );

  expect(field()).toHaveAttribute("placeholder", "Jumlah");
  await user.type(field(), "12");
  expect(field()).toHaveValue("12");
  expect(field()).toHaveAccessibleName("Jumlah");
});

test("a locked field keeps its text when the focus passes", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Quantity value="1800" isReadOnly onChange={onChange} />,
  );

  await user.tab();
  expect(field()).toHaveFocus();
  await user.tab();

  expect(onChange).not.toHaveBeenCalled();
});
