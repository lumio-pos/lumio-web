import { screen } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { apiServer, ok } from "../testing/api-server.ts";
import { renderApp } from "../testing/render-app.tsx";
import { session } from "../testing/session.ts";

beforeEach(() => {
  apiServer.use(http.get("/api/auth/get-session", () => ok(session())));
});

test("an unknown URL says so and leads back to the main page", async () => {
  const { user, router } = renderApp("/tidak-ada");

  expect(
    await screen.findByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Lumio");
  await user.click(screen.getByRole("link", { name: "Ke halaman utama" }));

  expect(
    await screen.findByRole("heading", { name: "Kamu sudah masuk" }),
  ).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/");
});

test("a page that fails shows what to do", async () => {
  vi.mocked(console.error).mockImplementation(() => {});
  const { router } = renderApp("/");
  const route = router.routesById["/_signed-in/"];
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
