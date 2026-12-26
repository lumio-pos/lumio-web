import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../testing/render-part.tsx";
import { OutletSelect } from "./outlet-select.tsx";

const outlets = [
  { id: "bintaro", name: "Kopi Senja · Bintaro" },
  { id: "kemang", name: "Kopi Senja · Kemang" },
];

const field = () => screen.getByRole("button", { name: /Outlet$/ });
const options = () =>
  screen.getAllByRole("option").map(({ textContent }) => textContent);

test("offers all outlets, which is no outlet of its own", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <OutletSelect outlets={outlets} outletId="kemang" onChange={onChange} />,
  );
  expect(field()).toHaveTextContent("Kopi Senja · Kemang");

  await user.click(field());
  expect(options()).toEqual([
    "Semua outlet",
    "Kopi Senja · Bintaro",
    "Kopi Senja · Kemang",
  ]);
  await user.click(screen.getByRole("option", { name: "Semua outlet" }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith(undefined);
});

test("a page about one outlet offers only outlets", async () => {
  const onChange = vi.fn();
  const { user } = renderPart(
    <OutletSelect
      outlets={outlets}
      outletId="bintaro"
      onChange={onChange}
      hasAll={false}
    />,
  );

  await user.click(field());
  expect(options()).toEqual(["Kopi Senja · Bintaro", "Kopi Senja · Kemang"]);
  await user.click(screen.getByRole("option", { name: "Kopi Senja · Kemang" }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith("kemang");
});
