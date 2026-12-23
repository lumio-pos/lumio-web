import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef, type Ref, useState } from "react";
import { expect, test } from "vitest";
import { createQueryClient } from "../../../lib/query-client.ts";
import { Providers } from "../../../providers.tsx";
import { PasswordField } from "./password-field.tsx";

function NewPasswordField({
  isReadOnly,
  ref,
}: {
  isReadOnly?: boolean;
  ref?: Ref<HTMLInputElement>;
}) {
  const [value, setValue] = useState("");
  return (
    <Providers queryClient={createQueryClient()}>
      <PasswordField
        label="Kata sandi baru"
        passwordName="kata sandi baru"
        autoComplete="new-password"
        value={value}
        onChange={setValue}
        isReadOnly={isReadOnly}
        ref={ref}
      />
    </Providers>
  );
}

const getField = () =>
  screen.getByLabelText<HTMLInputElement>("Kata sandi baru");
const getEye = (name: string) => screen.getByRole("button", { name });

test("shows and hides the password by mouse, with the caret in place", async () => {
  const user = userEvent.setup();
  render(<NewPasswordField />);
  await user.type(getField(), "rahasia");
  getField().setSelectionRange(3, 3);
  expect(getField()).toHaveAttribute("type", "password");

  await user.click(getEye("Tampilkan kata sandi baru"));
  expect(getField()).toHaveAttribute("type", "text");
  expect(getField()).toHaveFocus();
  await user.keyboard("X");
  expect(getField()).toHaveValue("rahXasia");

  await user.click(getEye("Sembunyikan kata sandi baru"));
  expect(getField()).toHaveAttribute("type", "password");
  expect(getField()).toHaveFocus();
});

test("shows and hides the password by keyboard, with the focus on the eye", async () => {
  const user = userEvent.setup();
  render(<NewPasswordField />);
  await user.click(getField());

  await user.tab();
  expect(getEye("Tampilkan kata sandi baru")).toHaveFocus();
  await user.keyboard(" ");
  expect(getField()).toHaveAttribute("type", "text");
  expect(getEye("Sembunyikan kata sandi baru")).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(getField()).toHaveAttribute("type", "password");
});

test("keeps a shown password away from spell checkers and known to password managers", async () => {
  const user = userEvent.setup();
  render(<NewPasswordField />);

  await user.click(getEye("Tampilkan kata sandi baru"));

  expect(getField()).toHaveAttribute("spellcheck", "false");
  expect(getField()).toHaveAttribute("autocapitalize", "none");
  expect(getField()).toHaveAttribute("autocomplete", "new-password");
});

test("hides the password when it turns read-only, and leaves it hidden", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<NewPasswordField />);
  await user.type(getField(), "rahasia");
  await user.click(getEye("Tampilkan kata sandi baru"));

  rerender(<NewPasswordField isReadOnly />);
  expect(getField()).toHaveAttribute("type", "password");
  expect(getField()).toHaveFocus();
  expect(getEye("Tampilkan kata sandi baru")).toBeDisabled();

  rerender(<NewPasswordField />);
  expect(getField()).toHaveAttribute("type", "password");
  expect(getEye("Tampilkan kata sandi baru")).toBeEnabled();
});

test("lets a page move the focus into the field", () => {
  const ref = createRef<HTMLInputElement>();
  render(<NewPasswordField ref={ref} />);

  ref.current?.focus();

  expect(getField()).toHaveFocus();
});
