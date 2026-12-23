import { StorefrontIcon } from "@phosphor-icons/react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Table, TableCell, TableHeaderCell } from "./table.tsx";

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

test("a text that may be cut can be read in full with the mouse", () => {
  render(<OutletTable />);

  expect(screen.getByTitle("Kopi Senja · Bintaro")).toBeInTheDocument();
});

test("the keyboard reaches the frame only when the table can scroll in it", () => {
  const { rerender } = render(<OutletTable />);
  expect(screen.queryByRole("region")).not.toBeInTheDocument();

  rerender(<OutletTable minWidth={584} />);

  expect(
    screen.getByRole("region", { name: "Per outlet hari ini" }),
  ).toHaveAttribute("tabindex", "0");
});
