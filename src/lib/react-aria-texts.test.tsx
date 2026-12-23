import { screen, waitFor } from "@testing-library/react";
import {
  Button,
  ComboBox,
  DateField,
  DateInput,
  DateSegment,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  SearchField,
  Select,
  SelectValue,
} from "react-aria-components";
import { expect, test } from "vitest";
import { renderPart } from "../testing/render-part.tsx";

const spoken = () =>
  document.querySelector("[data-live-announcer]")?.textContent;

test("a menu has a hidden button that closes it", async () => {
  const { user } = renderPart(
    <MenuTrigger>
      <Button>Aksi</Button>
      <Popover>
        <Menu aria-label="Aksi">
          <MenuItem>Ubah</MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>,
  );

  await user.click(screen.getByRole("button", { name: "Aksi" }));

  expect(
    screen.getAllByRole("button", { name: "Kembali ke halaman" }),
  ).not.toHaveLength(0);
});

test("a search is cleared and a choice is asked for", () => {
  renderPart(
    <>
      <SearchField aria-label="Cari" defaultValue="kopi">
        <Input />
        <Button />
      </SearchField>
      <Select aria-label="Outlet">
        <Button>
          <SelectValue />
        </Button>
      </Select>
    </>,
  );

  expect(
    screen.getByRole("button", { name: "Hapus pencarian" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Pilih Outlet" }),
  ).toBeInTheDocument();
});

test("a search in a list tells the number of hits", async () => {
  const { user } = renderPart(
    <ComboBox>
      <Label>Item</Label>
      <Input />
      <Button />
      <Popover>
        <ListBox>
          <ListBoxItem>Kopi susu</ListBoxItem>
          <ListBoxItem>Kopi hitam</ListBoxItem>
          <ListBoxItem>Teh manis</ListBoxItem>
        </ListBox>
      </Popover>
    </ComboBox>,
  );
  expect(
    screen.getByRole("button", { name: "Tampilkan pilihan Item" }),
  ).toBeInTheDocument();

  await user.type(screen.getByRole("combobox"), "kopi");
  await waitFor(() => expect(spoken()).toContain("2 pilihan."));
});

test("an empty part of a date says so", () => {
  renderPart(
    <DateField>
      <Label>Dari</Label>
      <DateInput>{(segment) => <DateSegment segment={segment} />}</DateInput>
    </DateField>,
  );

  const parts = screen.getAllByRole("spinbutton");
  expect(parts.map((part) => part.textContent)).toEqual(["hh", "bb", "tttt"]);
  for (const part of parts) {
    expect(part).toHaveAttribute("aria-valuetext", "Kosong");
  }
});

test("no text of a package is missing, because the page breaks where one is needed", () => {
  const english = import.meta.glob<Record<string, unknown>>(
    [
      "/node_modules/react-aria/dist/private/intl/*/en-US.mjs",
      "/node_modules/react-stately/dist/private/intl/*/en-US.mjs",
    ],
    { eager: true, import: "default" },
  );
  const texts = (window as unknown as Record<symbol, Record<string, object>>)[
    Symbol.for("react-aria.i18n.strings")
  ];

  // The one package that is not here in full has no at sign.
  for (const name of Object.keys(texts).filter((key) => key.startsWith("@"))) {
    const [library, part] = name.slice(1).split("/");
    const path = `/node_modules/${library}/dist/private/intl/${part}/en-US.mjs`;
    expect(Object.keys(texts[name]).sort(), name).toEqual(
      Object.keys(english[path]).sort(),
    );
  }
});
