import { screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { expect, test, vi } from "vitest";
import { openLayer, pressOutside } from "../../../testing/open-layer.tsx";
import { renderPart } from "../../../testing/render-part.tsx";
import { Drawer } from "../drawer/drawer.tsx";
import { ComboBox, type ComboBoxOption } from "./combo-box.tsx";

const milk = { id: "milk", name: "Susu UHT", secondary: "ml" };
const caramel = { id: "caramel", name: "Sirup karamel", secondary: "ml" };
const vanilla = { id: "vanilla", name: "Sirup vanila", secondary: "ml" };

type Props = Partial<ComponentProps<typeof ComboBox>>;

function Item({ value: initial = null, onChange, ...props }: Props) {
  const [value, setValue] = useState<ComboBoxOption | null>(initial);
  return (
    <>
      <ComboBox
        label="Item"
        value={value}
        onChange={(option) => {
          setValue(option);
          onChange?.(option);
        }}
        options={[milk, caramel, vanilla]}
        emptyText="Item tidak ditemukan"
        {...props}
      />
      <button type="button">Simpan</button>
    </>
  );
}

const field = () => screen.getByRole("combobox", { name: "Item" });
const options = () =>
  within(screen.getByRole("listbox"))
    .getAllByRole("option")
    .map((option) => option.textContent);

test("typing shows what fits, and the keyboard chooses", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Item onChange={onChange} />);

  await user.tab();
  expect(field()).toHaveFocus();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  await user.keyboard("sirup");
  expect(options()).toEqual(["Sirup karamel · ml", "Sirup vanila · ml"]);
  await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

  expect(onChange).toHaveBeenCalledExactlyOnceWith(vanilla);
  expect(field()).toHaveValue("Sirup vanila");
  expect(field()).toHaveFocus();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("the menu closes and the field is empty again when the form keeps no choice", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <ComboBox
      label="Item"
      value={null}
      onChange={onChange}
      options={[milk, caramel, vanilla]}
      emptyText="Item tidak ditemukan"
    />,
  );

  for (const option of [milk, caramel, caramel]) {
    onChange.mockClear();
    await user.type(field(), option.name);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith(option);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field()).toHaveValue("");
    expect(field()).toHaveFocus();
  }
});

test("the button opens all options with the chosen one marked", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(<Item value={milk} onChange={onChange} />);

  await user.click(screen.getByRole("button", { name: /^Tampilkan pilihan/ }));

  expect(options()).toHaveLength(3);
  expect(screen.getByRole("option", { selected: true })).toHaveTextContent(
    "Susu UHT · ml",
  );
  await user.click(screen.getByRole("option", { name: "Sirup karamel · ml" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith(caramel);
});

test.each(["{Escape}", "{Tab}"])(
  "%s keeps a text that the form knows, until something is chosen",
  async (key) => {
    function Known() {
      const [text, setText] = useState("");
      return (
        <>
          <Item text={text} onTextChange={setText} />
          <output aria-label="Teks">{text}</output>
        </>
      );
    }
    const { user } = renderPart(<Known />);

    await user.tab();
    await user.keyboard(`sirup${key}`);
    expect(field()).toHaveValue("sirup");
    expect(screen.getByRole("status", { name: "Teks" })).toHaveTextContent(
      "sirup",
    );
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.type(field(), " v");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(field()).toHaveValue("Sirup vanila");
    expect(screen.getByRole("status", { name: "Teks" })).toBeEmptyDOMElement();

    await user.type(field(), "x");
    await user.tab();
    expect(field()).toHaveValue("Sirup vanila");
    expect(screen.getByRole("status", { name: "Teks" })).toBeEmptyDOMElement();
  },
);

test.each(["{Escape}", "{Tab}"])(
  "%s in the middle of a search keeps the chosen option",
  async (key) => {
    const onChange = vi.fn();
    const { user } = renderPart(<Item value={milk} onChange={onChange} />);

    await user.tab();
    await user.keyboard(` xyz${key}`);

    expect(field()).toHaveValue("Susu UHT");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  },
);

test("an empty field is no choice", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Item value={milk} onChange={onChange} placeholder="Cari item" />,
  );

  await user.clear(field());

  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  expect(field()).toHaveAttribute("placeholder", "Cari item");
  await user.tab();
  expect(field()).toHaveValue("");
});

test("the first choice of a filter takes the chosen option back", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <Item value={milk} onChange={onChange} allLabel="Semua item" />,
  );
  const open = () =>
    user.click(screen.getByRole("button", { name: /^Tampilkan pilihan/ }));

  await open();
  expect(options()).toEqual([
    "Semua item",
    "Susu UHT · ml",
    "Sirup karamel · ml",
    "Sirup vanila · ml",
  ]);
  await user.click(screen.getByRole("option", { name: "Semua item" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(field()).toHaveValue("");
  expect(field()).toHaveAttribute("placeholder", "Semua item");

  // It is the choice of now, and choosing it once more changes nothing.
  await open();
  await user.click(screen.getByRole("option", { selected: true }));
  expect(onChange).toHaveBeenCalledOnce();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(field()).toHaveValue("");

  await user.type(field(), "sirup");
  expect(options()).toEqual(["Sirup karamel · ml", "Sirup vanila · ml"]);
  await user.clear(field());
  expect(options()[0]).toBe("Semua item");
  await user.keyboard("{ArrowDown}{Enter}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(field()).toHaveValue("");
});

test("a filter does not say all while the name of its option is still to come", () => {
  renderPart(<Item value={{ id: "milk", name: "" }} allLabel="Semua item" />);

  expect(field()).not.toHaveAttribute("placeholder");
});

test("the server searches when the person stops typing", async () => {
  const onSearch = vi.fn();
  const { user, rerender } = renderPart(
    <Item value={milk} onSearch={onSearch} options={[]} isLoading />,
  );
  // The chosen option need not be in the answer.
  expect(field()).toHaveValue("Susu UHT");

  await user.clear(field());
  await user.type(field(), " kar ");
  expect(onSearch).not.toHaveBeenCalled();
  expect(screen.getByRole("listbox")).toHaveTextContent("Memuat");
  await waitFor(() => expect(onSearch).toHaveBeenCalledExactlyOnceWith("kar"));

  // The browser filters no more: the server may also search the barcode.
  rerender(<Item onSearch={onSearch} options={[vanilla]} />);
  await user.click(screen.getByRole("option", { name: "Sirup vanila · ml" }));

  expect(field()).toHaveValue("Sirup vanila");
  await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith(""));
});

test("a scanner types a barcode and Enter, and the answer is taken when it comes", async () => {
  const onSearch = vi.fn();
  const onChange = vi.fn();
  const props = { onSearch, onChange };
  const { user, rerender } = renderPart(
    <Item {...props} options={[caramel]} isLoading />,
  );

  await user.type(field(), "8992761111113{Enter}");
  expect(field()).toHaveValue("8992761111113");
  await waitFor(() =>
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("8992761111113"),
  );
  // Still those of the search before.
  expect(onChange).not.toHaveBeenCalled();
  rerender(<Item {...props} options={[milk]} />);

  expect(onChange).toHaveBeenCalledExactlyOnceWith(milk);
  expect(field()).toHaveValue("Susu UHT");
  expect(field()).toHaveFocus();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("the answer to a scanner is also taken when the person has gone on", async () => {
  const onSearch = vi.fn();
  const { user, rerender } = renderPart(
    <Item onSearch={onSearch} options={[]} isLoading />,
  );
  const next = screen.getByRole("button", { name: "Simpan" });

  await user.type(field(), "8992761111113{Enter}{Tab}");
  expect(next).toHaveFocus();
  expect(field()).toHaveValue("8992761111113");
  await waitFor(() => expect(onSearch).toHaveBeenCalledOnce());
  rerender(<Item onSearch={onSearch} options={[milk]} />);

  expect(field()).toHaveValue("Susu UHT");
  expect(next).toHaveFocus();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("Enter takes none of several answers and leaves them open", async () => {
  const onSearch = vi.fn();
  const onChange = vi.fn();
  const { user } = renderPart(
    <Item
      onSearch={onSearch}
      onChange={onChange}
      options={[caramel, vanilla]}
    />,
  );

  await user.type(field(), "sirup");
  await waitFor(() => expect(onSearch).toHaveBeenCalledWith("sirup"));
  await user.keyboard("{Enter}");

  expect(field()).toHaveValue("sirup");
  expect(options()).toEqual(["Sirup karamel · ml", "Sirup vanila · ml"]);
  await user.keyboard("{ArrowDown}{Enter}");
  expect(onChange).toHaveBeenCalledExactlyOnceWith(caramel);
});

test("the menu stays closed after Escape when the server left the chosen option out", async () => {
  const { user } = renderPart(
    <Item value={milk} onSearch={() => {}} options={[caramel]} />,
  );

  await user.type(field(), "kar");
  expect(options()).toEqual(["Sirup karamel · ml"]);
  await user.keyboard("{Escape}");

  expect(field()).toHaveValue("Susu UHT");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("the menu says that nothing fits or that the options did not come", async () => {
  const { user, rerender } = renderPart(<Item />);
  // A screen reader hears only a region that was there before its text.
  const spoken = screen.getByRole("status");
  const expectMessage = (message: string) => {
    expect(screen.getByRole("listbox")).toHaveTextContent(message);
    expect(
      within(spoken).getByRole("img", { name: message }),
    ).toBeInTheDocument();
  };

  await user.type(field(), "teh");
  expectMessage("Item tidak ditemukan");

  rerender(<Item options={[]} failure="Item belum bisa dimuat." />);
  expectMessage("Item belum bisa dimuat.");
});

test("reads the helper text, then the error in its place", () => {
  const { rerender } = renderPart(<Item description="Stok 1.800 ml." />);
  expect(field()).toHaveAccessibleDescription("Stok 1.800 ml.");

  rerender(<Item description="Stok 1.800 ml." error="Pilih item." />);
  expect(field()).toBeInvalid();
  expect(field()).toHaveAccessibleDescription("Pilih item.");
});

test("a hidden label still names the field", () => {
  renderPart(<Item isLabelHidden size="small" />);

  expect(field()).toBeInTheDocument();
  expect(screen.queryByText("Item")).not.toBeInTheDocument();
});

test("a locked field keeps the focus and does not open", async () => {
  const { user } = renderPart(<Item value={milk} isReadOnly autoFocus />);

  await user.keyboard("{ArrowDown}x");
  expect(field()).toHaveFocus();
  await user.click(screen.getByRole("button", { name: /^Tampilkan pilihan/ }));

  expect(field()).toHaveValue("Susu UHT");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

test("a form finds the field, and a locked one says that it is disabled", () => {
  renderPart(<Item name="itemId" isReadOnly />);

  expect(field().closest("[data-field=itemId]")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("a press beside the drawer closes the menu, and the next one the drawer", async () => {
  const { user } = await openLayer((page) => (
    <Drawer {...page} title="Barang masuk">
      <Item />
    </Drawer>
  ));
  await user.type(field(), "su");
  expect(screen.getByRole("listbox")).toBeInTheDocument();

  await pressOutside(user);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(screen.getByRole("dialog")).toBeInTheDocument();

  await pressOutside(user);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
