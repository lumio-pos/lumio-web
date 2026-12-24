import { StorefrontIcon } from "@phosphor-icons/react";
import { render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { renderInRouter } from "../../../testing/render-in-router.tsx";
import { RowMenu } from "../menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "./table.tsx";

function OutletTable({ minWidth }: { minWidth?: number }) {
  return (
    <>
      <h2 id="outlets">Per outlet hari ini</h2>
      <Table aria-labelledby="outlets" minWidth={minWidth}>
        <thead>
          <tr>
            <TableHeaderCell>Outlet</TableHeaderCell>
            <TableHeaderCell align="right" width={150}>
              Penjualan bersih
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          <tr>
            <TableCell
              isRowHeader
              icon={StorefrontIcon}
              secondary="WIB · 1 shift buka"
            >
              Kopi Senja · Bintaro
            </TableCell>
            <TableCell align="right">Rp 1.120.000</TableCell>
          </tr>
        </tbody>
      </Table>
    </>
  );
}

test("is a table named by its heading, with headers for its columns and rows", () => {
  render(<OutletTable />);

  expect(
    screen.getByRole("table", { name: "Per outlet hari ini" }),
  ).toBeInTheDocument();
  expect(
    screen.getAllByRole("columnheader").map((header) => header.textContent),
  ).toEqual(["Outlet", "Penjualan bersih"]);
  expect(screen.getByRole("rowheader")).toHaveAccessibleName(
    "Kopi Senja · Bintaro WIB · 1 shift buka",
  );
  expect(screen.getByRole("cell")).toHaveTextContent(/^Rp 1\.120\.000$/);
});

test("can be named without a heading", () => {
  render(
    <Table aria-label="Badan usaha">
      <tbody>
        <tr>
          <TableCell isRowHeader>PT Kopi Senja</TableCell>
        </tr>
      </tbody>
    </Table>,
  );

  expect(
    screen.getByRole("table", { name: "Badan usaha" }),
  ).toBeInTheDocument();
});

test("a text that may be cut can be read in full with the mouse", () => {
  render(<OutletTable />);

  expect(screen.getByTitle("Kopi Senja · Bintaro")).toBeInTheDocument();
  expect(screen.getByTitle("WIB · 1 shift buka")).toBeInTheDocument();
});

test("a total stands out from the rows that it adds up", () => {
  render(
    <Table aria-labelledby="none">
      <tbody>
        <tr>
          <TableCell>Rp 5.240.000</TableCell>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <TableCell isTotal>Rp 27.585.000</TableCell>
        </tr>
      </tfoot>
    </Table>,
  );

  expect(screen.getByText("Rp 5.240.000")).toHaveClass("lumio-text-body-m");
  expect(screen.getByText("Rp 27.585.000")).toHaveClass("lumio-text-label");
});

test("a header tells that its column is in order, highest first", () => {
  render(
    <Table aria-labelledby="none">
      <thead>
        <tr>
          <TableHeaderCell>Produk</TableHeaderCell>
          <TableHeaderCell isDescending>Penjualan</TableHeaderCell>
        </tr>
      </thead>
    </Table>,
  );

  const sorted = screen.getByRole("columnheader", { name: "Penjualan" });
  expect(sorted).toHaveAttribute("aria-sort", "descending");
  expect(sorted).toHaveTextContent("Penjualan ↓");
  expect(
    screen.getByRole("columnheader", { name: "Produk" }),
  ).not.toHaveAttribute("aria-sort");
});

test("the keyboard reaches the frame only when the table can scroll in it", () => {
  const { rerender } = render(<OutletTable />);
  expect(screen.queryByRole("region")).not.toBeInTheDocument();

  rerender(<OutletTable minWidth={584} />);

  expect(
    screen.getByRole("region", { name: "Per outlet hari ini" }),
  ).toHaveAttribute("tabindex", "0");
});

const onDelete = vi.fn();

function RoleTable() {
  return (
    <>
      <h1 id="roles">Peran</h1>
      <Table aria-labelledby="roles">
        <thead>
          <tr>
            <TableHeaderCell>Nama</TableHeaderCell>
            <TableHeaderCell>Izin</TableHeaderCell>
            <TableHeaderCell width={72} isLabelHidden>
              Aksi
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          <TableRow>
            <TableLinkCell to="/sign-in" secondary="Bawaan Lumio">
              Kasir senior
            </TableLinkCell>
            <TableCell>
              <span>12 izin</span>
            </TableCell>
            <TableActionCell>
              <RowMenu
                name="Kasir senior"
                actions={[{ id: "end", label: "Hapus", onAction: onDelete }]}
              />
            </TableActionCell>
          </TableRow>
        </tbody>
      </Table>
    </>
  );
}

test("the name of a row is its link, and a hidden column label is still read", async () => {
  await renderInRouter(<RoleTable />);

  expect(screen.getByRole("rowheader")).toHaveAccessibleName(
    "Kasir senior Bawaan Lumio",
  );
  expect(screen.getByRole("link", { name: "Kasir senior" })).toHaveAttribute(
    "href",
    "/sign-in",
  );
  expect(
    screen.getByRole("columnheader", { name: "Aksi" }),
  ).toBeInTheDocument();
});

test.each([
  { place: "the row", find: () => screen.getByText("12 izin") },
  { place: "the name", find: () => screen.getByRole("link") },
])("a press on $place opens the link once", async ({ find }) => {
  const { user, router } = await renderInRouter(<RoleTable />);
  const entries = router.history.length;

  await user.click(find());

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(router.history.length).toBe(entries + 1);
});

test.each(["Control", "Meta"])(
  "a press on the row with %s opens a new tab",
  async (key) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const { user, router } = await renderInRouter(<RoleTable />);

    await user.keyboard(`{${key}>}`);
    await user.click(screen.getByText("12 izin"));
    await user.keyboard(`{/${key}}`);

    expect(open).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/sign-in$/),
      "_blank",
      "noopener",
    );
    expect(router.state.location.pathname).toBe("/");
    open.mockRestore();
  },
);

test("a press on the name with Ctrl is left to the browser", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const { user } = await renderInRouter(<RoleTable />);

  await user.keyboard("{Control>}");
  await user.click(screen.getByRole("link"));
  await user.keyboard("{/Control}");

  expect(open).not.toHaveBeenCalled();
  open.mockRestore();
});

test("a press with Ctrl opens a new tab when the browser selects the cell", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const { user } = await renderInRouter(<RoleTable />);
  const text = screen.getByText("12 izin");
  // As Firefox does on such a press.
  text.addEventListener("click", () =>
    window.getSelection()?.selectAllChildren(text),
  );

  await user.keyboard("{Control>}");
  await user.click(text);
  await user.keyboard("{/Control}");

  expect(open).toHaveBeenCalledOnce();
  open.mockRestore();
});

test("the arrow at the end of a row leads where its link does", async () => {
  const { user, router } = await renderInRouter(
    <Table aria-labelledby="none">
      <tbody>
        <TableRow>
          <TableLinkCell to="/sign-in">BTR-B-000470</TableLinkCell>
          <TableArrowCell />
        </TableRow>
      </tbody>
    </Table>,
  );

  await user.click(screen.getByRole("cell"));

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
});

test("a press in the menu of a row does not open the row", async () => {
  const { user, router } = await renderInRouter(<RoleTable />);

  await user.click(
    screen.getByRole("button", { name: "Aksi untuk Kasir senior" }),
  );
  // Between two items.
  await user.click(screen.getByRole("menu"));
  await user.click(screen.getByRole("menuitem", { name: "Hapus" }));

  expect(onDelete).toHaveBeenCalledOnce();
  expect(router.state.location.pathname).toBe("/");
});

test("a press that ends a selection of text does not open the row", async () => {
  const { user, router } = await renderInRouter(<RoleTable />);
  const text = screen.getByText("12 izin");

  await user.pointer([
    { keys: "[MouseLeft>]", target: text, offset: 0 },
    { target: text, offset: 5 },
    { keys: "[/MouseLeft]" },
  ]);

  expect(window.getSelection()?.toString()).toBe("12 iz");
  expect(router.state.location.pathname).toBe("/");
});

test("while it loads, the table is busy and its bars are not read", () => {
  render(
    <Table aria-labelledby="roles" isBusy>
      <tbody>
        <TableSkeleton rows={6} columns={3} />
      </tbody>
    </Table>,
  );

  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("row")).not.toBeInTheDocument();
  expect(screen.getAllByRole("row", { hidden: true })).toHaveLength(6);
});

test("a message takes all columns", () => {
  render(
    <Table aria-labelledby="roles">
      <tbody>
        <TableMessage columns={3}>Belum ada peran</TableMessage>
      </tbody>
    </Table>,
  );

  expect(screen.getByRole("cell", { name: "Belum ada peran" })).toHaveAttribute(
    "colspan",
    "3",
  );
});
