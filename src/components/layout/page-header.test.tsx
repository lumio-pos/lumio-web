import { screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { renderInRouter } from "../../testing/render-in-router.tsx";
import { Badge } from "../ui/badge/badge.tsx";
import { PageHeader } from "./page-header.tsx";

function Product() {
  const [isActive, setIsActive] = useState(true);
  return (
    <PageHeader
      title="Es Kopi"
      badge={!isActive && <Badge tone="neutral">Diarsipkan</Badge>}
      actions={
        <button type="button" onClick={() => setIsActive(false)}>
          Arsipkan
        </button>
      }
    />
  );
}

test("the title keeps its name and the focus when a badge comes beside it", async () => {
  await renderInRouter(<Product />);
  const title = screen.getByRole("heading", { level: 1, name: "Es Kopi" });
  title.focus();
  expect(screen.queryByText("Diarsipkan")).not.toBeInTheDocument();

  // Without the mouse, which would take the focus along.
  screen.getByRole("button", { name: "Arsipkan" }).click();

  expect(await screen.findByText("Diarsipkan")).toBeVisible();
  expect(screen.getByRole("heading", { level: 1, name: "Es Kopi" })).toBe(
    title,
  );
  expect(title).toHaveFocus();
});
