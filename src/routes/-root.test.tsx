import { screen } from "@testing-library/react";
import { delay, http } from "msw";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { apiServer, fail, ok } from "../testing/api-server.ts";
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

test("the document has one title at any time", async () => {
  const counts = new Set<number>();
  const observer = new MutationObserver(() => {
    counts.add(document.querySelectorAll("title").length);
  });
  onTestFinished(() => observer.disconnect());
  apiServer.use(
    http.get("/api/auth/get-session", async () => {
      await delay(1100);
      return ok(session());
    }),
    http.post("/api/auth/sign-out", () => ok(null)),
  );
  const { user } = renderApp("/tidak-ada");
  const homeLink = await screen.findByRole("link", {
    name: "Ke halaman utama",
  });
  observer.observe(document, { childList: true, subtree: true });

  await user.click(homeLink);
  await screen.findByRole("img", { name: "Memuat" }, { timeout: 2000 });
  const signOut = await screen.findByRole("button", { name: "Keluar" });
  apiServer.use(http.get("/api/auth/get-session", () => fail(401, "E-110006")));
  await user.click(signOut);
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });

  expect(document.title).toBe("Masuk · Lumio");
  expect([...counts]).toEqual([1]);
});
