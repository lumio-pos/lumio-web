import { screen, waitFor } from "@testing-library/react";
import { delay, http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { apiServer, fail, ok } from "../testing/api-server.ts";
import { renderApp } from "../testing/render-app.tsx";
import { session } from "../testing/session.ts";

test("a page outside the shell that fails shows what to do", async () => {
  vi.mocked(console.error).mockImplementation(() => {});
  const { router } = renderApp("/reset-password");
  const route = router.routesById["/reset-password"];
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
  await screen.findByRole("img", { name: "Memuat" }, { timeout: 2000 });
  observer.observe(document, { childList: true, subtree: true });

  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));
  await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));
  apiServer.use(http.get("/api/auth/get-session", () => fail(401, "E-110006")));
  await user.click(screen.getByRole("button", { name: "Keluar" }));
  await screen.findByRole("heading", { name: "Masuk ke Lumio" });

  expect(document.title).toBe("Masuk · Lumio");
  expect([...counts]).toEqual([1]);
});

test("an address that cannot be decoded says so and leads to the start page", async () => {
  apiServer.use(http.get("/api/auth/get-session", () => ok(session())));
  const { user } = renderApp("/50%");

  expect(
    await screen.findByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Lumio");
  await user.click(screen.getByRole("link", { name: "Ke Beranda" }));
  await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));
});
