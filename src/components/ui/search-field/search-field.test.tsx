import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { SearchField } from "./search-field.tsx";

const onChange = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  onChange.mockClear();
});

const search = (value: string) => (
  <SearchField label="Cari produk" value={value} onChange={onChange} />
);
const field = () => screen.getByRole("searchbox", { name: "Cari produk" });
const type = (text: string) =>
  fireEvent.change(field(), { target: { value: text } });
const pass = (milliseconds: number) =>
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });

test("answers when the person stops typing, once and without spaces at the ends", () => {
  renderPart(search(""));

  type("ko");
  pass(299);
  type(" kopi ");
  pass(299);
  expect(onChange).not.toHaveBeenCalled();
  pass(1);

  expect(onChange).toHaveBeenCalledExactlyOnceWith("kopi");
  expect(field()).toHaveValue(" kopi ");
});

test("Enter answers at once, and nothing follows it", () => {
  renderPart(search(""));

  type("kopi");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(onChange).toHaveBeenCalledExactlyOnceWith("kopi");

  pass(1000);
  expect(onChange).toHaveBeenCalledOnce();
});

test("Escape clears and answers at once", () => {
  renderPart(search("kopi"));

  fireEvent.keyDown(field(), { key: "Escape" });

  expect(onChange).toHaveBeenCalledExactlyOnceWith("");
  expect(field()).toHaveValue("");
});

test("the clear button is there only for a text, and keeps the focus in the field", () => {
  renderPart(search("kopi"));

  fireEvent.click(screen.getByRole("button", { name: "Hapus pencarian" }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith("");
  expect(field()).toHaveValue("");
  expect(field()).toHaveFocus();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("the answer leaves what was typed since, and a new value replaces it", () => {
  const { rerender } = renderPart(search(""));
  type("kopi ");
  pass(300);
  type("kopi s");

  rerender(search("kopi"));
  expect(field()).toHaveValue("kopi s");

  // Another filter was cleared, or the person went back.
  rerender(search(""));
  expect(field()).toHaveValue("");
  pass(1000);
  expect(onChange).toHaveBeenCalledExactlyOnceWith("kopi");
});

test("takes no more than the API", () => {
  renderPart(search(""));

  expect(field()).toHaveAttribute("maxlength", "120");
});
