import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { expect, test } from "vitest";
import type { FieldProps } from "../../form/field-props.ts";
import { TextArea } from "./text-area.tsx";

function FooterField(props: Partial<FieldProps<string>>) {
  const [value, setValue] = useState("");
  return (
    <TextArea
      label="Teks bawah struk"
      value={value}
      onChange={setValue}
      {...props}
    />
  );
}

const field = () => screen.getByRole("textbox", { name: "Teks bawah struk" });

test("takes several lines after a click on the label", async () => {
  const user = userEvent.setup();
  render(<FooterField />);

  await user.click(screen.getByText("Teks bawah struk"));
  await user.keyboard("Terima kasih!{Enter}Wi-Fi: kopisenja");

  expect(field()).toHaveValue("Terima kasih!\nWi-Fi: kopisenja");
});

test("reads the helper text, then the error in its place, with the field", () => {
  const description = "Boleh beberapa baris.";
  const { rerender } = render(<FooterField description={description} />);

  expect(field()).toBeValid();
  expect(field()).toHaveAccessibleDescription(description);

  rerender(<FooterField description={description} error="Terlalu panjang." />);
  expect(field()).toBeInvalid();
  expect(field()).toHaveAccessibleDescription("Terlalu panjang.");
  expect(screen.queryByText(description)).not.toBeInTheDocument();
});

test("keeps the focus, refuses typing and says it is disabled while it is read-only", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<FooterField autoFocus />);
  await user.keyboard("Terima kasih");
  expect(field().closest("[aria-disabled]")).toBeNull();

  rerender(<FooterField isReadOnly />);
  await user.keyboard("{Enter}Wi-Fi");

  expect(field()).toHaveFocus();
  expect(field()).toHaveValue("Terima kasih");
  // On an element around the text it also covers the label and the helper text.
  expect(field().closest('[aria-disabled="true"]')).toBeInTheDocument();
});
