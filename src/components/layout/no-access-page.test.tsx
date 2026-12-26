import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderPart } from "../../testing/render-part.tsx";
import { NoAccessPage } from "./no-access-page.tsx";

test("a closed page gives the reason that is not the role", async () => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <NoAccessPage
          name={{ id: "test.page", defaultMessage: "Tambah produk" }}
          reason="Produk berlaku di semua outlet."
        />
      ),
    }),
    history: createMemoryHistory(),
  });
  renderPart(<RouterProvider router={router} />);

  expect(
    await screen.findByRole("heading", {
      level: 2,
      name: "Kamu tidak punya akses ke Tambah produk",
    }),
  ).toBeVisible();
  expect(screen.getByText("Produk berlaku di semua outlet.")).toBeVisible();
  expect(screen.queryByText(/Peranmu/)).not.toBeInTheDocument();
});
