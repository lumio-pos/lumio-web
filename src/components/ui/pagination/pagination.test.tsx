import { screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { Pagination } from "./pagination.tsx";

function StaffPages({ start = 1, total }: { start?: number; total: number }) {
  const [page, setPage] = useState(start);
  return (
    <Pagination page={page} total={total} noun="staf" onChange={setPage} />
  );
}

const previous = () =>
  screen.getByRole("button", { name: "Halaman sebelumnya" });
const next = () => screen.getByRole("button", { name: "Halaman berikutnya" });

test("moves through the pages and says which rows it shows", async () => {
  const { user } = renderPart(<StaffPages total={1240} start={24} />);
  expect(
    screen.getByText("Menampilkan 1.151–1.200 dari 1.240 staf"),
  ).toHaveAttribute("aria-live", "polite");

  await user.click(next());
  expect(
    screen.getByText("Menampilkan 1.201–1.240 dari 1.240 staf"),
  ).toBeInTheDocument();

  await user.click(previous());
  expect(
    screen.getByText("Menampilkan 1.151–1.200 dari 1.240 staf"),
  ).toBeInTheDocument();
});

test("at an end the button keeps the focus and does nothing", async () => {
  const { user } = renderPart(<StaffPages total={100} />);
  expect(previous()).toHaveAttribute("aria-disabled", "true");
  expect(next()).not.toHaveAttribute("aria-disabled");

  await user.tab();
  await user.tab();
  await user.keyboard("{Enter}");
  expect(next()).toHaveFocus();
  expect(next()).toHaveAttribute("aria-disabled", "true");
  await user.keyboard("{Enter}");

  expect(
    screen.getByText("Menampilkan 51–100 dari 100 staf"),
  ).toBeInTheDocument();
});

test.each([0, 1, 50])("shows nothing for %i rows", (total) => {
  const { container } = renderPart(<StaffPages total={total} />);

  expect(container).toBeEmptyDOMElement();
});

test.each([
  { total: 120, lastPage: 3 },
  { total: 0, lastPage: 1 },
])(
  "a page past the end of $total rows goes to page $lastPage",
  ({ total, lastPage }) => {
    const onChange = vi.fn();
    renderPart(
      <Pagination page={9} total={total} noun="staf" onChange={onChange} />,
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith(lastPage);
  },
);
