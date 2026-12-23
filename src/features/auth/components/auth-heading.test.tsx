import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { Input, Label, TextField } from "react-aria-components";
import { expect, test } from "vitest";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { AuthHeading } from "./auth-heading.tsx";

test("takes the focus when nothing else has it", () => {
  render(
    <StrictMode>
      <AuthHeading title="Masuk ke Lumio">Pakai akun kamu.</AuthHeading>
      <input aria-label="Email" />
    </StrictMode>,
  );

  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("leaves the focus to a field with autoFocus", () => {
  render(
    <StrictMode>
      <AuthHeading title="Lupa kata sandi">Tulis email kamu.</AuthHeading>
      <TextField autoFocus>
        <Label>Email</Label>
        <Input />
      </TextField>
    </StrictMode>,
  );

  expect(screen.getByRole("textbox", { name: "Email" })).toHaveFocus();
});

test("takes the focus when a new title replaces the focused form", () => {
  const { rerender } = render(
    <>
      <AuthHeading title="Terima undangan">Buat kata sandi.</AuthHeading>
      <input aria-label="Kata sandi" autoFocus />
    </>,
  );
  rerender(
    <AuthHeading title="Undangan sudah tidak berlaku">
      Minta undangan baru.
    </AuthHeading>,
  );

  expect(
    screen.getByRole("heading", { name: "Undangan sudah tidak berlaku" }),
  ).toHaveFocus();
});

test("shows the banner and lets a field point at the intro", () => {
  render(
    <>
      <AuthHeading
        title="Masuk ke Lumio"
        introId="intro"
        banner={
          <StatusBanner tone="error">Email atau kata sandi salah.</StatusBanner>
        }
      >
        Pakai akun kamu.
      </AuthHeading>
      <input aria-label="Email" aria-describedby="intro" />
    </>,
  );

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Email atau kata sandi salah.",
  );
  expect(
    screen.getByRole("textbox", { name: "Email" }),
  ).toHaveAccessibleDescription("Pakai akun kamu.");
});
