import { screen } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { MoneyField } from "./money-field.tsx";

type Props = Partial<ComponentProps<typeof MoneyField>>;

function Price({ value: initial = null, onChange, ...props }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <MoneyField
      label="Harga"
      value={value}
      onChange={(amount) => {
        setValue(amount);
        onChange?.(amount);
      }}
      autoFocus
      {...props}
    />
  );
}

const field = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Harga" });

/** The text with the caret as a line. */
function shown() {
  const { value, selectionStart } = field();
  const caret = selectionStart ?? 0;
  return `${value.slice(0, caret)}|${value.slice(caret)}`.replace(
    "\u00a0",
    " ",
  );
}

test.each([
  {
    what: "a digit in the middle",
    from: "Rp 22.0|00",
    keys: "{Backspace}5",
    to: "Rp 22.5|00",
    amount: 22_500,
  },
  {
    what: "a dot, backwards",
    from: "Rp 1.022.|000",
    keys: "{Backspace}{Backspace}",
    to: "Rp 102|.000",
    amount: 102_000,
  },
  {
    what: "a dot, forwards",
    from: "Rp 1.022|.000",
    keys: "{Delete}{Delete}",
    to: "Rp 102.2|00",
    amount: 102_200,
  },
  {
    what: "the first digit",
    from: "Rp 2|0.000",
    keys: "{Backspace}3",
    to: "Rp 3|0.000",
    amount: 30_000,
  },
  {
    what: "a digit too many",
    from: "Rp 22|.000",
    keys: "5",
    to: "Rp 225|.000",
    amount: 225_000,
  },
  {
    what: "a digit in front of the currency",
    from: "|Rp 22.000",
    keys: "1",
    to: "Rp 1|22.000",
    amount: 122_000,
  },
  {
    what: "the currency",
    from: "Rp |22.000",
    keys: "{Backspace}",
    to: "Rp |22.000",
    amount: 22_000,
  },
])("the caret keeps its place: $what", async ({ from, keys, to, amount }) => {
  const onChange = vi.fn();
  const start = Number(from.replaceAll(/\D/g, ""));
  const { user } = renderPart(<Price value={start} onChange={onChange} />);
  const caret = from.indexOf("|");
  field().setSelectionRange(caret, caret);
  expect(shown()).toBe(from);

  await user.keyboard(keys);

  expect(shown()).toBe(to);
  expect(onChange).toHaveBeenLastCalledWith(amount);
});

test("groups while typing, keeps digits only, and is null when it is empty", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price onChange={onChange} />);
  expect(field()).toHaveValue("");
  expect(field()).toHaveAttribute("inputmode", "numeric");

  await user.keyboard("1a5-0.0.0 0");
  expect(shown()).toBe("Rp 150.000|");
  expect(onChange).toHaveBeenLastCalledWith(150_000);

  await user.clear(field());
  expect(field()).toHaveValue("");
  expect(onChange).toHaveBeenLastCalledWith(null);
});

test("0 is an amount, and zeros in front of one go", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price onChange={onChange} />);

  await user.keyboard("0");
  expect(shown()).toBe("Rp 0|");
  expect(onChange).toHaveBeenLastCalledWith(0);

  await user.keyboard("5000");
  expect(shown()).toBe("Rp 5.000|");

  field().setSelectionRange(4, 4);
  await user.keyboard("{Backspace}");
  expect(shown()).toBe("Rp |000");
  expect(onChange).toHaveBeenLastCalledWith(0);
  await user.tab();
  expect(field()).toHaveValue("Rp\u00a00");
});

test("takes a pasted amount without its fraction", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price value={5000} onChange={onChange} />);

  field().select();
  await user.paste("Rp22.000,00");

  expect(shown()).toBe("Rp 22.000|");
  expect(onChange).toHaveBeenLastCalledWith(22_000);
});

test("keeps a typed fraction in view without counting it, until the field is left", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price onChange={onChange} />);

  await user.keyboard("15000,");
  expect(shown()).toBe("Rp 15.000,|");
  await user.keyboard("00");
  expect(shown()).toBe("Rp 15.000,00|");
  expect(onChange).toHaveBeenLastCalledWith(15_000);

  await user.tab();
  expect(field()).toHaveValue("Rp\u00a015.000");
});

test("a third digit makes a thousands separator of the comma", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price onChange={onChange} />);

  await user.keyboard("15,000");

  expect(shown()).toBe("Rp 15.000|");
  expect(onChange).toHaveBeenLastCalledWith(15_000);
});

test("Backspace goes through the fraction and the comma", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price onChange={onChange} />);
  await user.keyboard("15000,00");

  await user.keyboard("{Backspace}");
  expect(shown()).toBe("Rp 15.000,0|");
  await user.keyboard("{Backspace}{Backspace}");
  expect(shown()).toBe("Rp 15.000|");
  expect(onChange).toHaveBeenLastCalledWith(15_000);
  await user.keyboard("{Backspace}");
  expect(shown()).toBe("Rp 1.500|");
});

test.each([
  {
    what: "in the fraction",
    from: "Rp 15.000,4|5",
    keys: "{Backspace}6",
    to: "Rp 15.000,6|5",
    amount: 15_000,
  },
  {
    what: "in front of the comma",
    from: "Rp 15.000|,45",
    keys: "{Backspace}2",
    to: "Rp 15.002|,45",
    amount: 15_002,
  },
  {
    what: "at a deleted comma, with the fraction gone",
    from: "Rp 15.000,|45",
    keys: "{Backspace}",
    to: "Rp 15.000|",
    amount: 15_000,
  },
])(
  "the caret keeps its place beside a fraction: $what",
  async ({ from, keys, to, amount }) => {
    const onChange = vi.fn();
    const { user } = renderPart(<Price onChange={onChange} />);
    await user.keyboard("15000,45");
    const caret = from.indexOf("|");
    field().setSelectionRange(caret, caret);
    expect(shown()).toBe(from);

    await user.keyboard(keys);

    expect(shown()).toBe(to);
    expect(onChange).toHaveBeenLastCalledWith(amount);
  },
);

test.each([
  {
    what: "the comma and a digit behind it",
    from: 9,
    to: 11,
    left: "Rp 15.000|",
  },
  {
    what: "the comma and a digit in front",
    from: 8,
    to: 10,
    left: "Rp 1.500|",
  },
])(
  "no digit of a fraction becomes rupiah without $what",
  async ({ from, to, left }) => {
    const { user } = renderPart(<Price />);
    await user.keyboard("15000,45");
    field().setSelectionRange(from, to);

    await user.keyboard("{Backspace}");

    expect(shown()).toBe(left);
  },
);

test("a third digit inside a fraction loses none of the others", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price onChange={onChange} />);
  await user.keyboard("15000,45");
  field().setSelectionRange(11, 11);

  await user.keyboard("6");

  expect(shown()).toBe("Rp 15.000.46|5");
  expect(onChange).toHaveBeenLastCalledWith(15_000_465);
});

test("a minus typed behind a fraction comes first", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price hasSign onChange={onChange} />);

  await user.keyboard("6000,50-");

  expect(shown()).toBe("-Rp 6.000,50|");
  expect(onChange).toHaveBeenLastCalledWith(-6000);
});

test.each([
  { what: "upwards", keys: "0", to: "+Rp 10.000.000.000.000|", sign: 1 },
  { what: "downwards", keys: "0-", to: "-Rp 10.000.000.000.000|", sign: -1 },
])("takes no amount beyond 10 trillion, $what", async ({ keys, to, sign }) => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Price value={1_000_000_000_000} onChange={onChange} hasSign />,
  );

  await user.keyboard(`{End}${keys}`);
  expect(shown()).toBe(to);

  await user.keyboard("0");

  expect(shown()).toBe(to);
  expect(onChange).toHaveBeenLastCalledWith(sign * 10_000_000_000_000);
});

test("shows a larger amount from outside, which can only be made smaller", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Price value={500_000_000_000_000} onChange={onChange} />,
  );
  field().setSelectionRange(4, 4);

  await user.keyboard("1");
  expect(shown()).toBe("Rp 5|00.000.000.000.000");
  expect(onChange).toHaveBeenLastCalledWith(500_000_000_000_000);

  await user.keyboard("{End}{Backspace}");
  expect(shown()).toBe("Rp 50.000.000.000.000|");
  expect(onChange).toHaveBeenLastCalledWith(50_000_000_000_000);
});

test("a pasted amount that is too large changes nothing", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Price value={5000} onChange={onChange} hasSign />,
  );

  field().select();
  await user.paste("-Rp10.000.000.000.001");

  expect(shown()).toBe("+Rp 5.000|");
  expect(onChange).toHaveBeenLastCalledWith(5000);
});

test("leaves the currency to a label that has it", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Price hasCurrency={false} onChange={onChange} />,
  );

  await user.keyboard("5000");
  expect(shown()).toBe("5.000|");

  field().setSelectionRange(1, 1);
  await user.keyboard("2");
  expect(shown()).toBe("52|.000");
  expect(onChange).toHaveBeenLastCalledWith(52_000);

  await user.clear(field());
  expect(field()).toHaveValue("");
});

test("shows an amount that comes from outside", async () => {
  const { user, rerender } = renderPart(
    <MoneyField label="Harga" value={null} onChange={() => {}} autoFocus />,
  );
  await user.keyboard("5");

  rerender(<MoneyField label="Harga" value={22_000} onChange={() => {}} />);

  expect(field()).toHaveValue("Rp\u00a022.000");
});

test("has the texts and the read-only state of a text field", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Price
      value={22_000}
      onChange={onChange}
      error="Tulis harga."
      isReadOnly
    />,
  );

  await user.keyboard("5");

  expect(field()).toHaveAccessibleDescription("Tulis harga.");
  expect(field()).toHaveValue("Rp\u00a022.000");
  expect(onChange).not.toHaveBeenCalled();
});

test("stands small in a column that names it, with a hint while it is empty", async () => {
  const { user } = renderPart(
    <Price size="small" isLabelHidden placeholder="Rp 0" />,
  );

  expect(field()).toHaveAttribute("placeholder", "Rp 0");
  await user.keyboard("5000");
  expect(field()).toHaveValue("Rp\u00a05.000");
});

test.each([
  { what: "nothing for a plus", keys: "6000", to: "+Rp 6.000|", amount: 6000 },
  { what: "a minus first", keys: "-2000", to: "-Rp 2.000|", amount: -2000 },
  { what: "a minus last", keys: "6000-", to: "-Rp 6.000|", amount: -6000 },
  { what: "a plus for the minus", keys: "-60+0", to: "+Rp 600|", amount: 600 },
  { what: "a minus alone", keys: "-", to: "-|", amount: null },
])("a change of a price takes $what", async ({ keys, to, amount }) => {
  const onChange = vi.fn();
  const { user } = renderPart(<Price hasSign onChange={onChange} />);

  await user.keyboard(keys);

  expect(shown()).toBe(to);
  expect(onChange).toHaveBeenLastCalledWith(amount);
});

test("the sign of a change can be deleted, and no minus stays without a digit", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Price value={-2000} onChange={onChange} hasSign />,
  );
  // The number pad of an iPhone has no minus.
  expect(field()).not.toHaveAttribute("inputmode");
  expect(field()).toHaveValue("-Rp\u00a02.000");

  field().setSelectionRange(1, 1);
  await user.keyboard("{Backspace}");
  expect(shown()).toBe("+Rp |2.000");
  expect(onChange).toHaveBeenLastCalledWith(2000);

  await user.clear(field());
  await user.keyboard("-0");
  expect(onChange).toHaveBeenLastCalledWith(0);
  await user.tab();
  expect(field()).toHaveValue("+Rp\u00a00");

  await user.clear(field());
  await user.keyboard("-");
  await user.tab();
  expect(field()).toHaveValue("");
});
