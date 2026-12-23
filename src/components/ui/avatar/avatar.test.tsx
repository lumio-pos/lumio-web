import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Avatar } from "./avatar.tsx";

test.each([
  { name: "Rina Wijaya", initials: "RW" },
  { name: "raden ajeng kartini", initials: "RK" },
  { name: "Rina", initials: "R" },
  { name: "siti@warungsiti.example", initials: "S" },
])("the avatar of $name shows $initials", ({ name, initials }) => {
  render(<Avatar name={name} size={32} />);

  expect(screen.getByText(initials)).toHaveAttribute("aria-hidden", "true");
});
