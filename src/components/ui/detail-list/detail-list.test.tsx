import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DetailList } from "./detail-list.tsx";

test("each value stands with its label, in the order given", () => {
  render(
    <DetailList
      items={[
        { label: "Peran", value: "Kasir" },
        {
          label: "Email",
          value: <a href="mailto:andi@kopi.id">andi@kopi.id</a>,
        },
      ]}
    />,
  );

  const terms = screen.getAllByRole("term");
  expect(terms.map((term) => term.textContent)).toEqual(["Peran", "Email"]);
  const [role, email] = screen.getAllByRole("definition");
  expect(role).toHaveTextContent("Kasir");
  expect(email).toContainElement(screen.getByRole("link"));
});
