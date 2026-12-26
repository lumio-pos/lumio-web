import { render, screen, within } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { expect, test } from "vitest";
import { AuthLayout } from "./auth-layout.tsx";

test("puts the page in main and the panel beside it, without a heading", () => {
  render(
    <IntlProvider locale="id" defaultLocale="id">
      <AuthLayout panel="sign-up">
        <h1>Daftarkan usahamu</h1>
      </AuthLayout>
    </IntlProvider>,
  );

  expect(
    within(screen.getByRole("main")).getByRole("heading"),
  ).toHaveTextContent("Daftarkan usahamu");
  expect(screen.getAllByRole("heading")).toHaveLength(1);
  expect(screen.getByRole("banner")).toHaveTextContent("Lumio");
  expect(screen.getByRole("contentinfo")).toHaveTextContent(
    `© ${new Date().getFullYear()} Lumio`,
  );
  expect(screen.getByRole("complementary")).toHaveTextContent(
    "Coba Lumio gratis 30 hari",
  );
});
