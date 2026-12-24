import {
  createBrowserHistory,
  createRootRoute,
  createRouter,
  Link,
  RouterProvider,
  useBlocker,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";
import { act, screen } from "@testing-library/react";
import { expect, onTestFinished, test, vi } from "vitest";
import { renderPart } from "../testing/render-part.tsx";
import { opensRecord, useCloseRecord } from "./record-in-address.ts";

/** A list of outlets. An open one has unsaved input, so the router would ask. */
function List() {
  const { outletId } = useSearch({ strict: false });
  const navigate = useNavigate();
  const close = useCloseRecord(
    () => void navigate({ to: "/", replace: true, ignoreBlocker: true }),
  );
  useBlocker({
    shouldBlockFn: () => outletId !== undefined,
    enableBeforeUnload: false,
  });
  return outletId === undefined ? (
    <Link to="/" search={{ outletId: "kemang" }} {...opensRecord}>
      Kemang
    </Link>
  ) : (
    <button type="button" onClick={close}>
      Tutup
    </button>
  );
}

/** With the history of a browser, because the one in memory never asks on Back. */
function openList(url: string) {
  window.history.replaceState(null, "", url);
  const history = createBrowserHistory();
  onTestFinished(() => history.destroy());
  const router = createRouter({
    routeTree: createRootRoute({ component: List }),
    history,
    scrollRestoration: true,
  });
  return { ...renderPart(<RouterProvider router={router} />), history };
}

test("a record that its list opened closes with a step back", async () => {
  const { user, history } = openList("/");
  const link = await screen.findByRole("link", { name: "Kemang" });
  const scrollTo = vi.spyOn(window, "scrollTo");
  await user.click(link);
  const close = await screen.findByRole("button", { name: "Tutup" });
  expect(history.location.href).toBe("/?outletId=kemang");
  // The list below the record keeps its place.
  expect(scrollTo).not.toHaveBeenCalled();

  await user.click(close);

  expect(
    await screen.findByRole("link", { name: "Kemang" }),
  ).toBeInTheDocument();
  expect(history.location.href).toBe("/");
  expect(history.canGoBack()).toBe(false);
});

test("a record that is closed twice at once goes one step back", async () => {
  const { user, history } = openList("/");
  // jsdom makes one step of two at once. A browser takes both.
  const back = vi.spyOn(window.history, "back");
  const closeTwice = async () => {
    const close = await screen.findByRole("button", { name: "Tutup" });
    act(() => {
      close.click();
      close.click();
    });
    await screen.findByRole("link", { name: "Kemang" });
  };

  await user.click(await screen.findByRole("link", { name: "Kemang" }));
  await closeTwice();
  expect(back).toHaveBeenCalledTimes(1);

  // The same entry once more, by the button of the browser.
  act(() => history.forward());
  await closeTwice();
  expect(back).toHaveBeenCalledTimes(2);
});

test("a record that was opened by its address leaves no entry behind", async () => {
  const { user, history } = openList("/?outletId=kemang");

  await user.click(await screen.findByRole("button", { name: "Tutup" }));

  expect(
    await screen.findByRole("link", { name: "Kemang" }),
  ).toBeInTheDocument();
  expect(history.location.href).toBe("/");
  expect(history.canGoBack()).toBe(false);
});
