import { render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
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

test("the title and the action are part of the alert", () => {
  render(
    <StatusBanner
      tone="error"
      title="Outlet belum tersimpan"
      action={<button type="button">Coba lagi</button>}
    >
      Isianmu tetap ada di sini.
    </StatusBanner>,
  );

  const alert = within(screen.getByRole("alert"));
  expect(alert.getByText("Outlet belum tersimpan")).toBeInTheDocument();
  expect(alert.getByText("Isianmu tetap ada di sini.")).toBeInTheDocument();
  expect(alert.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
});

test("a static banner is part of the page: no alert, and no scrolling to it", () => {
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
  const text = "Peran Pemilik selalu punya semua izin.";
  const { unmount } = render(
    <StatusBanner tone="neutral">{text}</StatusBanner>,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(text);
  expect(scrollIntoView).toHaveBeenCalledOnce();
  unmount();

  render(
    <StatusBanner tone="neutral" isStatic>
      {text}
    </StatusBanner>,
  );

  expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(scrollIntoView).toHaveBeenCalledOnce();
});

test("a message can have a button that puts it away", async () => {
  const onClose = vi.fn();
  const { user } = renderPart(
    <StatusBanner tone="success" onClose={onClose}>
      Kata sandi baru tersimpan.
    </StatusBanner>,
  );

  await user.click(screen.getByRole("button", { name: "Tutup" }));

  expect(onClose).toHaveBeenCalledOnce();
});
