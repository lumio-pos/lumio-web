import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TextField, type TextFieldProps } from "./text-field.tsx";

function EmailField(props: Partial<TextFieldProps>) {
  const [value, setValue] = useState("");
  return (
    <>
      <p id="notice">Sesi berakhir.</p>
      <TextField
        label="Email"
        type="email"
        value={value}
        onChange={setValue}
        {...props}
      />
    </>
  );
}

test("takes what is typed after a click on the label", async () => {
  const user = userEvent.setup();
  render(<EmailField />);

  await user.click(screen.getByText("Email"));
  await user.keyboard("rina@contoh.id");

  expect(screen.getByRole("textbox", { name: "Email" })).toHaveValue(
    "rina@contoh.id",
  );
});

test("reads the helper text, then the error in its place, with the field", () => {
  const helper = {
    description: "Dipakai untuk masuk.",
    "aria-describedby": "notice",
  };
  const { rerender } = render(<EmailField {...helper} />);
  const field = screen.getByRole("textbox", { name: "Email" });

  expect(field).toBeValid();
  expect(field).toHaveAccessibleDescription(
    "Dipakai untuk masuk. Sesi berakhir.",
  );

  rerender(<EmailField {...helper} error="Tulis email kamu." />);
  expect(field).toBeInvalid();
  expect(field).toHaveAccessibleDescription("Tulis email kamu. Sesi berakhir.");
  expect(screen.queryByText("Dipakai untuk masuk.")).not.toBeInTheDocument();

  rerender(<EmailField {...helper} />);
  expect(field).toBeValid();
  expect(field).toHaveAccessibleDescription(
    "Dipakai untuk masuk. Sesi berakhir.",
  );
});

test("reads a helper text that arrives later, until it leaves again", () => {
  const { rerender } = render(<EmailField />);
  const field = screen.getByRole("textbox", { name: "Email" });

  rerender(<EmailField description="Dipakai untuk masuk." />);
  expect(field).toHaveAccessibleDescription("Dipakai untuk masuk.");

  rerender(<EmailField />);
  expect(field).not.toHaveAttribute("aria-describedby");
});

test("asks the browser for an email and takes it as it is typed", () => {
  render(<EmailField />);
  const field = screen.getByRole("textbox", { name: "Email" });

  expect(field).toHaveAttribute("type", "email");
  expect(field).toHaveAttribute("spellcheck", "false");
  expect(field).toHaveAttribute("autocapitalize", "none");
  expect(field).toHaveAttribute("autocorrect", "off");
});

test("asks a phone for a number, or for the digits of a text", () => {
  render(
    <>
      <EmailField label="Nomor telepon" type="tel" />
      <EmailField label="Harga" type="text" inputMode="numeric" />
    </>,
  );

  expect(
    screen.getByRole("textbox", { name: "Nomor telepon" }),
  ).toHaveAttribute("type", "tel");
  expect(screen.getByRole("textbox", { name: "Harga" })).toHaveAttribute(
    "inputmode",
    "numeric",
  );
});

test("shows its keys to the form and still lets them reach the layer around it", async () => {
  const user = userEvent.setup();
  const onKeyDown = vi.fn();
  const onLayerKeyDown = vi.fn();
  render(
    <div onKeyDown={onLayerKeyDown}>
      <EmailField autoFocus onKeyDown={onKeyDown} />
    </div>,
  );

  await user.keyboard("{Escape}");

  expect(onKeyDown).toHaveBeenCalledOnce();
  expect(onLayerKeyDown).toHaveBeenCalledOnce();
});

test("keeps the focus, refuses typing and says it is disabled while it is read-only", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<EmailField autoFocus />);
  const field = screen.getByRole("textbox", { name: "Email" });
  await user.keyboard("rina");
  expect(field.closest("[aria-disabled]")).toBeNull();

  rerender(<EmailField isReadOnly />);
  await user.keyboard("wijaya");

  expect(field).toHaveFocus();
  expect(field).toHaveValue("rina");
  // On an element around the input it also covers the label and the helper text.
  expect(field.closest('[aria-disabled="true"]')).toBeInTheDocument();
});

test("a suffix stands behind the value and is read with the field", () => {
  render(
    <EmailField
      type="text"
      label="Jumlah"
      value="1.800"
      suffix="ml"
      description="Paling banyak 3 angka di belakang koma."
    />,
  );

  const field = screen.getByRole("textbox", { name: "Jumlah" });
  expect(field).toHaveValue("1.800");
  expect(field).toHaveAccessibleDescription(
    "ml Paling banyak 3 angka di belakang koma.",
  );
});

test("a label that the column shows already is only read", () => {
  render(<EmailField size="small" isLabelHidden />);

  expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
  expect(screen.queryByText("Email")).not.toBeInTheDocument();
});
