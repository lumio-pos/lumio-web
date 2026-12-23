import { screen } from "@testing-library/react";
import { expect, onTestFinished, test, vi } from "vitest";
import { renderApp } from "../testing/render-app.tsx";

test("opens the page of the URL with the default title", async () => {
  renderApp("/");

  expect(
    await screen.findByRole("heading", { name: "Lumio" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Lumio");
});

test("an unknown URL says so and leads back to the main page", async () => {
  const { user, router } = renderApp("/tidak-ada");

  expect(
    await screen.findByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Lumio");
  await user.click(screen.getByRole("link", { name: "Ke halaman utama" }));

  expect(
    await screen.findByRole("heading", { name: "Lumio" }),
  ).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/");
});

test("a page that fails shows what to do", async () => {
  vi.mocked(console.error).mockImplementation(() => {});
  const { router } = renderApp("/");
  const route = router.routesById["/"];
  const { component } = route.options;
  onTestFinished(() => {
    route.update({ component });
  });
  route.update({
    component: () => {
      throw new Error("broken page");
    },
  });

  expect(
    await screen.findByRole("heading", { name: "Ada yang tidak beres" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Muat ulang halaman" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Lumio");
  expect(console.error).toHaveBeenCalled();
  vi.mocked(console.error).mockClear();
});
