import { screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { ReorderButtons } from "./reorder-buttons.tsx";

function List({ isDisabled }: { isDisabled?: boolean }) {
  const [names, setNames] = useState(["Tunai", "BCA EDC", "QRIS BCA"]);
  return (
    <ol>
      {names.map((name, index) => (
        <li key={name}>
          <span>{name}</span>
          <ReorderButtons
            name={name}
            position={index + 1}
            total={names.length}
            isDisabled={isDisabled}
            onMove={(step) => {
              const moved = [...names];
              moved.splice(index, 1);
              moved.splice(index + step, 0, name);
              setNames(moved);
            }}
          />
        </li>
      ))}
    </ol>
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const names = () =>
  screen
    .getAllByRole("listitem")
    .map((row) => row.querySelector("span")?.textContent);
const spoken = () =>
  within(screen.getByRole("status")).queryByRole("img")?.ariaLabel;

test("moves a row, tells its new place, and stays on the button", async () => {
  const { user } = renderPart(<List />);

  await user.click(button("Turunkan Tunai"));

  expect(names()).toEqual(["BCA EDC", "Tunai", "QRIS BCA"]);
  await waitFor(() => expect(spoken()).toBe("Tunai sekarang urutan 2 dari 3."));
  expect(button("Turunkan Tunai")).toHaveFocus();
});

test("at an end the focus goes to the other button of the row", async () => {
  const { user } = renderPart(<List />);

  await user.click(button("Naikkan BCA EDC"));
  expect(names()).toEqual(["BCA EDC", "Tunai", "QRIS BCA"]);
  expect(button("Naikkan BCA EDC")).toBeDisabled();
  expect(button("Turunkan BCA EDC")).toHaveFocus();

  await user.keyboard("{Enter}{Enter}");
  expect(names()).toEqual(["Tunai", "QRIS BCA", "BCA EDC"]);
  expect(button("Turunkan BCA EDC")).toBeDisabled();
  expect(button("Naikkan BCA EDC")).toHaveFocus();
  expect(spoken()).toBe("BCA EDC sekarang urutan 3 dari 3.");
});

test("the ends of the list and a list that is off have nothing to press", () => {
  const { rerender } = renderPart(<List />);
  expect(button("Naikkan Tunai")).toBeDisabled();
  expect(button("Turunkan Tunai")).toBeEnabled();
  expect(button("Naikkan QRIS BCA")).toBeEnabled();
  expect(button("Turunkan QRIS BCA")).toBeDisabled();

  rerender(<List isDisabled />);

  for (const each of screen.getAllByRole("button")) expect(each).toBeDisabled();
});
