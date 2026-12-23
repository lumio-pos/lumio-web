import { screen } from "@testing-library/react";

/** What every page behind sign-in shows, and no other page. */
export function findShell() {
  return screen.findByRole("navigation", { name: "Menu utama" });
}
