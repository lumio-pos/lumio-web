import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { NoResults } from "./no-results.tsx";

test("says what was not found and takes the filters off", async () => {
  const onClear = vi.fn();
  const { user } = renderPart(
    <NoResults
      title="Outlet tidak ditemukan"
      description="Tidak ada outlet dengan filter ini."
      onClear={onClear}
    />,
  );
  expect(
    screen.getByRole("heading", { level: 2, name: "Outlet tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Tidak ada outlet dengan filter ini."),
  ).toBeInTheDocument();
  // The picture says nothing that the text does not.
  expect(screen.queryByRole("img")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(onClear).toHaveBeenCalledOnce();
});
