import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { StatusBanner } from "./status-banner.tsx";

test("is an alert with its text", () => {
  render(
    <StatusBanner tone="error">Email atau kata sandi salah.</StatusBanner>,
  );

  expect(screen.getByRole("alert")).toHaveTextContent(
    /^Email atau kata sandi salah\.$/,
  );
});

test("describes a field that points at its id", () => {
  render(
    <>
      <StatusBanner tone="warning" id="notice">
        Sesi berakhir. Silakan masuk lagi.
      </StatusBanner>
      <input aria-label="Kata sandi" aria-describedby="notice" />
    </>,
  );

  expect(
    screen.getByRole("textbox", { name: "Kata sandi" }),
  ).toHaveAccessibleDescription("Sesi berakhir. Silakan masuk lagi.");
});
