import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Dialog } from "../dialog/dialog.tsx";
import { ToastProvider, useToast } from "./toast.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function ToastButton({ text }: { text: string }) {
  const showToast = useToast();
  return (
    <button type="button" onClick={() => showToast(text)}>
      {text}
    </button>
  );
}

const show = (text: string) =>
  fireEvent.click(screen.getByRole("button", { name: text }));

test("speaks from a status that is there before, for four seconds", () => {
  render(
    <ToastProvider>
      <ToastButton text="Outlet ditambahkan" />
    </ToastProvider>,
  );
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();

  show("Outlet ditambahkan");
  pass(3999);
  expect(status).toHaveTextContent("Outlet ditambahkan");
  pass(1);
  expect(status).toBeEmptyDOMElement();
});

test("the next toast takes the place of the last one, for four seconds of its own", () => {
  render(
    <ToastProvider>
      <ToastButton text="Outlet ditambahkan" />
      <ToastButton text="Outlet diarsipkan" />
    </ToastProvider>,
  );
  const status = screen.getByRole("status");

  show("Outlet ditambahkan");
  pass(3000);
  show("Outlet diarsipkan");
  expect(status).toHaveTextContent(/^Outlet diarsipkan$/);
  pass(3999);
  expect(status).toHaveTextContent(/^Outlet diarsipkan$/);
  pass(1);
  expect(status).toBeEmptyDOMElement();
});

test("the same text twice comes as a new element, so it is read out twice", () => {
  render(
    <ToastProvider>
      <ToastButton text="Perubahan disimpan" />
    </ToastProvider>,
  );
  const status = screen.getByRole("status");

  show("Perubahan disimpan");
  const first = status.firstElementChild;
  show("Perubahan disimpan");

  expect(status).toHaveTextContent(/^Perubahan disimpan$/);
  expect(status.firstElementChild).not.toBe(first);
});

test("an open dialog hides the page from screen readers, but not the toast", () => {
  const page = (isOpen: boolean) => (
    <ToastProvider>
      <ToastButton text="Outlet ditambahkan" />
      {isOpen && <Dialog title="Ganti nama" onClose={() => {}} />}
    </ToastProvider>
  );
  const { rerender } = render(page(false));
  show("Outlet ditambahkan");

  rerender(page(true));

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Outlet ditambahkan");
});
